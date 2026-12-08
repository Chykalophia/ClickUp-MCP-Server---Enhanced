/**
 * Task-list payload shaping: custom fields are trimmed to what their values
 * need by default, a summary shape is available, and the untouched fields are
 * available on request. Fixtures are invented.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const mockGet = jest.fn();

jest.mock('../clickup-client/index.js', () => ({
  createClickUpClient: () => ({ get: mockGet, post: jest.fn(), put: jest.fn(), delete: jest.fn() }),
  ClickUpClient: class {
    get = mockGet;
    post = jest.fn();
    put = jest.fn();
    delete = jest.fn();
  },
  getApiToken: () => 'pk_test_token_1234567890abcdef',
}));

jest.mock('../utils/markdown', () => ({
  prepareContentForClickUp: jest.fn((content: string) => ({ description: content })),
  processClickUpResponse: jest.fn((task: unknown) => task),
  markdownToHtml: jest.fn((s: string) => s),
  htmlToMarkdown: jest.fn((s: string) => s),
}));

import { enforceStrictParams } from '../utils/tool-registration.js';
import { setupTaskTools } from '../tools/task-tools';
import { setupViewsTools } from '../tools/views-tools-setup';
import {
  shapeTaskList,
  slimCustomField,
  slimTaskCustomFields,
  summarizeTask,
} from '../utils/task-payload';

const options = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `opt-${i}-0000-4000-8000-000000000000`,
    name: `Option ${i}`,
    color: '#04A9F4',
    orderindex: i,
    label: undefined as string | undefined,
  }));

const dropdown = (value: unknown, optionCount = 40) => ({
  id: 'cf-dropdown',
  name: 'Stage',
  type: 'drop_down',
  type_config: {
    default: 0,
    placeholder: null,
    new_drop_down: true,
    options: options(optionCount),
  },
  date_created: '1700000000000',
  hide_from_guests: false,
  required: false,
  value,
});

const labelOptions = () =>
  ['Red', 'Green', 'Blue', 'Amber'].map((label, i) => ({
    id: `label-${i}`,
    label,
    color: '#ff0000',
    orderindex: i,
  }));

const labels = (value: unknown) => ({
  id: 'cf-labels',
  name: 'Channels',
  type: 'labels',
  type_config: { options: labelOptions() },
  value,
});

const currency = (value: unknown) => ({
  id: 'cf-currency',
  name: 'Budget',
  type: 'currency',
  type_config: { precision: 2, currency_type: 'EUR', default: null },
  value,
});

const text = (value: unknown) => ({
  id: 'cf-text',
  name: 'Notes',
  type: 'short_text',
  type_config: {},
  value,
});

const checkbox = (value: unknown) => ({
  id: 'cf-check',
  name: 'Approved',
  type: 'checkbox',
  type_config: {},
  value,
});

/** A task in the raw shape ClickUp returns, carrying the bulk that was measured. */
function rawTask(i: number) {
  return {
    id: `task${i}`,
    custom_id: null,
    name: `Example task ${i}`,
    text_content: 'Plain text body '.repeat(20),
    description: 'Plain text body '.repeat(20),
    status: { id: 'st1', status: 'in progress', color: '#5f55ee', orderindex: 1, type: 'custom' },
    orderindex: `${i}.0000`,
    date_created: '1700000000000',
    date_updated: '1700000500000',
    date_closed: null,
    creator: { id: 1, username: 'Sam Example', color: '#000', email: 'sam@example.com' },
    assignees: [
      {
        id: 2,
        username: 'Alex Example',
        color: '#7b68ee',
        initials: 'AE',
        email: 'alex@example.com',
        profilePicture: 'https://attachments.clickup.com/profilePictures/2_abc.jpg',
      },
    ],
    watchers: [{ id: 1, username: 'Sam Example', email: 'sam@example.com' }],
    tags: [{ name: 'backend', tag_fg: '#fff', tag_bg: '#000', creator: 1 }],
    parent: null,
    priority: { id: '2', priority: 'high', color: '#ffcc00', orderindex: '2' },
    due_date: '1700100000000',
    start_date: null,
    custom_fields: [
      dropdown(i % 3),
      dropdown(undefined),
      { ...dropdown(null), id: 'cf-dropdown-2' },
      labels(['label-1', 'label-3']),
      currency(1250),
      text(''),
      checkbox(false),
    ],
    list: { id: 'l1', name: 'Example List', access: true },
    project: { id: 'f1', name: 'Example Folder', hidden: false, access: true },
    folder: { id: 'f1', name: 'Example Folder', hidden: false, access: true },
    space: { id: 'sp1' },
    url: `https://app.clickup.com/t/task${i}`,
    sharing: { public: false, public_share_expires_on: null, token: null, seo_optimized: false },
    permission_level: 'create',
  };
}

describe('slimCustomField', () => {
  it.each([undefined, null, '', []])('drops a field whose value is %p', value => {
    expect(slimCustomField(text(value))).toBeUndefined();
  });

  it('keeps 0 and false, which are real values', () => {
    expect(slimCustomField(checkbox(false))).toEqual({
      id: 'cf-check',
      name: 'Approved',
      type: 'checkbox',
      value: false,
    });
    expect(slimCustomField({ id: 'n', name: 'Count', type: 'number', value: 0 })).toEqual({
      id: 'n',
      name: 'Count',
      type: 'number',
      value: 0,
    });
  });

  it('keeps exactly the selected dropdown option, by orderindex 0', () => {
    expect(slimCustomField(dropdown(0))).toEqual({
      id: 'cf-dropdown',
      name: 'Stage',
      type: 'drop_down',
      value: 0,
      type_config: {
        options: [
          {
            id: 'opt-0-0000-4000-8000-000000000000',
            name: 'Option 0',
            color: '#04A9F4',
            orderindex: 0,
          },
        ],
      },
    });
  });

  it('matches a dropdown value given as an option id', () => {
    const slim = slimCustomField(dropdown('opt-7-0000-4000-8000-000000000000'));
    expect((slim?.type_config as any).options).toEqual([
      expect.objectContaining({ name: 'Option 7', orderindex: 7 }),
    ]);
  });

  it('matches orderindex as a string', () => {
    const slim = slimCustomField(dropdown('3'));
    expect((slim?.type_config as any).options).toEqual([
      expect.objectContaining({ name: 'Option 3' }),
    ]);
  });

  it('keeps every selected label and no others', () => {
    const slim = slimCustomField(labels(['label-0', 'label-2']));
    expect((slim?.type_config as any).options).toEqual([
      { id: 'label-0', label: 'Red', color: '#ff0000', orderindex: 0 },
      { id: 'label-2', label: 'Blue', color: '#ff0000', orderindex: 2 },
    ]);
  });

  it('keeps currency_type for currency fields', () => {
    expect(slimCustomField(currency(10))).toEqual({
      id: 'cf-currency',
      name: 'Budget',
      type: 'currency',
      value: 10,
      type_config: { currency_type: 'EUR' },
    });
  });

  it('drops type_config for other types', () => {
    expect(slimCustomField(text('hello'))).toEqual({
      id: 'cf-text',
      name: 'Notes',
      type: 'short_text',
      value: 'hello',
    });
  });

  it('keeps an unmatched option value as is, without options', () => {
    expect(slimCustomField(dropdown(99))).toEqual({
      id: 'cf-dropdown',
      name: 'Stage',
      type: 'drop_down',
      value: 99,
    });
  });

  it('keeps the scale of rating and manual progress fields', () => {
    const rating = {
      id: 'r',
      name: 'Score',
      type: 'emoji',
      type_config: { code_point: '2b50', count: 5, extra: 'x' },
      value: 3,
    };
    const progress = {
      id: 'p',
      name: 'Done',
      type: 'manual_progress',
      type_config: { method: 'manual', start: 0, end: 200 },
      value: { current: 50 },
    };
    expect(slimCustomField(rating)?.type_config).toEqual({ code_point: '2b50', count: 5 });
    expect(slimCustomField(progress)?.type_config).toEqual({ start: 0, end: 200 });
  });

  it.each(['constructor', '__proto__', 'toString'])('handles a field type named %s', type => {
    expect(
      slimCustomField({ id: 'z', name: 'Odd', type, type_config: { a: 1 }, value: 1 })
    ).toEqual({
      id: 'z',
      name: 'Odd',
      type,
      value: 1,
    });
  });

  it('does not match an option that has no orderindex by its absence', () => {
    const field = {
      id: 'd',
      name: 'Odd',
      type: 'drop_down',
      type_config: { options: [{ id: 'x', name: 'No index' }] },
      value: 'undefined',
    };
    expect(slimCustomField(field)).toEqual({
      id: 'd',
      name: 'Odd',
      type: 'drop_down',
      value: 'undefined',
    });
  });

  it('tolerates a dropdown with no type_config', () => {
    const { type_config: _omit, ...bare } = dropdown(1);
    expect(slimCustomField(bare)).toEqual({
      id: 'cf-dropdown',
      name: 'Stage',
      type: 'drop_down',
      value: 1,
    });
  });
});

describe('task shaping', () => {
  it('leaves a task with no custom_fields alone', () => {
    const task = { id: 't', name: 'No fields' };
    expect(slimTaskCustomFields(task)).toBe(task);
    expect(() => shapeTaskList({ tasks: [task, null, 'x'] })).not.toThrow();
  });

  it('does not mutate the input', () => {
    const task = rawTask(0);
    const before = JSON.stringify(task);
    shapeTaskList({ tasks: [task] });
    shapeTaskList({ tasks: [task] }, { detail: 'summary' });
    expect(JSON.stringify(task)).toBe(before);
  });

  it('summarizes with the object shapes the task card reads', () => {
    expect(summarizeTask(rawTask(4))).toEqual({
      id: 'task4',
      name: 'Example task 4',
      url: 'https://app.clickup.com/t/task4',
      due_date: '1700100000000',
      date_updated: '1700000500000',
      status: { status: 'in progress', type: 'custom', color: '#5f55ee', orderindex: 1 },
      priority: { priority: 'high', color: '#ffcc00' },
      assignees: [{ id: 2, username: 'Alex Example', initials: 'AE', color: '#7b68ee' }],
      tags: [{ name: 'backend', tag_bg: '#000', tag_fg: '#fff' }],
      list: { id: 'l1', name: 'Example List' },
      folder: { id: 'f1', name: 'Example Folder', hidden: false },
      space: { id: 'sp1' },
    });
  });

  it('passes entries that are not objects through unchanged', () => {
    expect(shapeTaskList({ tasks: [null, 'x'] }, { detail: 'summary' }).tasks).toEqual([null, 'x']);
    expect(shapeTaskList({ tasks: [null, 'x'] }).tasks).toEqual([null, 'x']);
  });

  it('returns a response without a tasks array unchanged', () => {
    const odd = { err: 'nope' };
    expect(shapeTaskList(odd)).toBe(odd);
  });
});

let client: Client;
let server: McpServer;

async function call(name: string, args: Record<string, unknown>) {
  const res = (await client.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content?: Array<{ text?: string }>;
  };
  const textOut = (res.content ?? []).map(c => c.text ?? '').join('\n');
  return { failed: res.isError === true, text: textOut };
}

/** Parses a tool result, skipping the prose prefix clickup_get_view_tasks adds. */
function parse(textOut: string) {
  return JSON.parse(textOut.slice(textOut.indexOf('{')));
}

beforeEach(async () => {
  mockGet.mockReset();
  server = enforceStrictParams(new McpServer({ name: 'test-server', version: '1.0.0' }));
  setupTaskTools(server);
  setupViewsTools(server);
  const [ct, st] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([server.connect(st), client.connect(ct)]);
});

afterEach(async () => {
  await client.close();
  await server.close();
});

const TOOLS: Array<[string, Record<string, unknown>]> = [
  ['clickup_get_filtered_team_tasks', { team_id: '123' }],
  ['clickup_get_tasks', { list_id: 'l1' }],
  ['clickup_get_view_tasks', { view_id: 'v1' }],
];

describe.each(TOOLS)('%s', (tool, baseArgs) => {
  beforeEach(() => {
    mockGet.mockImplementation(async () => ({ tasks: [rawTask(0), rawTask(1)], last_page: false }));
  });

  it('trims custom fields by default and keeps last_page', async () => {
    const { failed, text: out } = await call(tool, baseArgs);
    expect(failed).toBe(false);
    const body = parse(out);
    expect(body.last_page).toBe(false);
    expect(body.tasks).toHaveLength(2);

    const fields = body.tasks[0].custom_fields;
    expect(fields.map((f: any) => f.id)).toEqual([
      'cf-dropdown',
      'cf-labels',
      'cf-currency',
      'cf-check',
    ]);
    expect(fields[0].type_config.options).toHaveLength(1);
    expect(fields[0].type_config.options[0].name).toBe('Option 0');
    // Everything else on the task is untouched in the full shape.
    expect(body.tasks[0].watchers).toBeDefined();
    expect(body.tasks[0].description).toBeDefined();
  });

  it('returns the untouched fields with include_custom_field_config', async () => {
    const body = parse((await call(tool, { ...baseArgs, include_custom_field_config: true })).text);
    expect(body.tasks[0].custom_fields).toEqual(rawTask(0).custom_fields);
    expect(body.last_page).toBe(false);
  });

  it('returns the summary shape with detail: summary', async () => {
    const body = parse((await call(tool, { ...baseArgs, detail: 'summary' })).text);
    expect(body.last_page).toBe(false);
    expect(body.tasks[0]).toEqual(summarizeTask(rawTask(0)));
    expect(body.tasks[0].custom_fields).toBeUndefined();
    expect(body.tasks[0].description).toBeUndefined();
  });

  it('does not forward the shape parameters to ClickUp', async () => {
    await call(tool, { ...baseArgs, detail: 'summary', include_custom_field_config: true });
    const sent = JSON.stringify(mockGet.mock.calls);
    expect(sent).not.toContain('detail');
    expect(sent).not.toContain('include_custom_field_config');
  });

  it('rejects an unknown detail value', async () => {
    const { failed } = await call(tool, { ...baseArgs, detail: 'tiny' });
    expect(failed).toBe(true);
  });
});

describe('page size', () => {
  const page = () => ({
    tasks: Array.from({ length: 100 }, (_, i) => rawTask(i)),
    last_page: false,
  });

  it('keeps a 100-task page with large dropdowns within budget', async () => {
    mockGet.mockImplementation(async () => page());
    const raw = JSON.stringify(page()).length;
    const full = (await call('clickup_get_filtered_team_tasks', { team_id: '123' })).text.length;
    const summary = (
      await call('clickup_get_filtered_team_tasks', { team_id: '123', detail: 'summary' })
    ).text.length;

    // Measured on this fixture: raw 1.48 MB, default 249 KB, summary 54 KB.
    expect(full).toBeLessThan(raw * 0.2);
    expect(summary).toBeLessThan(60_000);
    expect(summary).toBeLessThan(full / 4);
  });
});
