/** How much of each task a task-list tool returns. */
export type TaskDetail = 'summary' | 'full';

/** Options for {@link shapeTaskList}. */
export interface TaskListShapeOptions {
  /** `summary` returns identity, status, priority, dates, assignees, tags and location only. Default `full`. */
  detail?: TaskDetail;
  /** In the `full` shape, return custom fields exactly as ClickUp sent them. No effect on `summary`. */
  includeCustomFieldConfig?: boolean;
}

type Json = Record<string, unknown>;

const OPTION_KEYS = ['id', 'name', 'label', 'color', 'orderindex'] as const;

/** The `type_config` keys a value of each type needs to be read; other types keep none. */
const CONFIG_KEYS: Readonly<Record<string, readonly string[]>> = {
  currency: ['currency_type'],
  emoji: ['code_point', 'count'],
  manual_progress: ['start', 'end'],
};

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** Copies the listed keys, skipping those that are null or absent. */
function pick(source: Json, keys: readonly string[]): Json {
  const out: Json = {};
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null) out[key] = source[key];
  }
  return out;
}

/** Dropdown values arrive as the option's `orderindex` (a number) or its `id`. */
function optionMatches(option: Json, key: unknown): boolean {
  if (key === undefined || key === null) return false;
  if (option.id === key) return true;
  return option.orderindex !== undefined && String(option.orderindex) === String(key);
}

function selectedOptions(field: Json): Json[] {
  const config = isRecord(field.type_config) ? field.type_config : undefined;
  const options = Array.isArray(config?.options) ? config.options.filter(isRecord) : [];
  const keys = Array.isArray(field.value) ? field.value : [field.value];
  return options
    .filter(option => keys.some(key => optionMatches(option, key)))
    .map(option => pick(option, OPTION_KEYS));
}

/**
 * Reduces one task custom field to what its value needs to be read.
 *
 * Keeps `id`, `name`, `type` and `value`. `drop_down` and `labels` keep only the
 * selected options in `type_config.options`; `currency` keeps `currency_type`,
 * `emoji` (rating) keeps `code_point` and `count`, `manual_progress` keeps `start`
 * and `end`; every other type loses `type_config`. A value that matches no option
 * is kept as is, without options.
 *
 * @param field - A custom field entry from a ClickUp task.
 * @returns The reduced field, or `undefined` when it has no value. `0` and `false` count as values.
 */
export function slimCustomField(field: unknown): Json | undefined {
  if (!isRecord(field) || isEmptyValue(field.value)) return undefined;
  const slim: Json = pick(field, ['id', 'name', 'type']);
  slim.value = field.value;

  if (field.type === 'drop_down' || field.type === 'labels') {
    const options = selectedOptions(field);
    if (options.length > 0) slim.type_config = { options };
  } else if (
    typeof field.type === 'string' &&
    CONFIG_KEYS[field.type] &&
    isRecord(field.type_config)
  ) {
    const config = pick(field.type_config, CONFIG_KEYS[field.type]);
    if (Object.keys(config).length > 0) slim.type_config = config;
  }
  return slim;
}

/**
 * Applies {@link slimCustomField} to a task's `custom_fields`, dropping empty ones.
 *
 * @param task - A ClickUp task object.
 * @returns A shallow copy of the task, or the input itself when it has no `custom_fields` array.
 */
export function slimTaskCustomFields<T>(task: T): T {
  if (!isRecord(task) || !Array.isArray(task.custom_fields)) return task;
  const custom_fields = task.custom_fields
    .map(slimCustomField)
    .filter((field): field is Json => field !== undefined);
  return { ...task, custom_fields } as T;
}

function mapRecords(value: unknown, keys: readonly string[]): Json[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(isRecord).map(item => pick(item, keys));
}

function pickRecord(value: unknown, keys: readonly string[]): Json | undefined {
  return isRecord(value) ? pick(value, keys) : undefined;
}

/**
 * Reduces a task to the fields a task list needs: identity, status, dates,
 * people and location. Nested objects keep ClickUp's shape with fewer keys.
 *
 * @param task - A ClickUp task object.
 * @returns The summary, without null or absent fields.
 */
export function summarizeTask(task: unknown): Json {
  if (!isRecord(task)) return {};
  const summary = pick(task, [
    'id',
    'custom_id',
    'name',
    'parent',
    'url',
    'due_date',
    'start_date',
    'date_updated',
  ]);
  const nested: Json = {
    status: pickRecord(task.status, ['status', 'type', 'color', 'orderindex']),
    priority: pickRecord(task.priority, ['priority', 'color']),
    assignees: mapRecords(task.assignees, ['id', 'username', 'initials', 'color']),
    tags: mapRecords(task.tags, ['name', 'tag_bg', 'tag_fg']),
    list: pickRecord(task.list, ['id', 'name']),
    folder: pickRecord(task.folder, ['id', 'name', 'hidden']),
    space: pickRecord(task.space, ['id']),
  };
  for (const [key, value] of Object.entries(nested)) {
    if (value !== undefined) summary[key] = value;
  }
  return summary;
}

/**
 * Shapes a task-list response for a tool result. Every key other than `tasks`,
 * such as `last_page`, is kept, and an entry of `tasks` that is not an object is
 * passed through unchanged.
 *
 * @param result - A response carrying a `tasks` array.
 * @param options - Detail level and custom field handling.
 * @returns A shallow copy with each task reshaped, or the input itself when it has no `tasks` array.
 */
export function shapeTaskList<T>(result: T, options: TaskListShapeOptions = {}): T {
  if (!isRecord(result) || !Array.isArray(result.tasks)) return result;
  const { detail = 'full', includeCustomFieldConfig = false } = options;
  let tasks: unknown[] = result.tasks;
  if (detail === 'summary')
    tasks = tasks.map(task => (isRecord(task) ? summarizeTask(task) : task));
  else if (!includeCustomFieldConfig) tasks = tasks.map(slimTaskCustomFields);
  return { ...result, tasks } as T;
}
