import { sum } from "d3-array";

import { Amount } from "../../entries/index.ts";
import { Position } from "../../entries/position.ts";
import { collect } from "../../lib/result.ts";
import type { ValidationT, Validator } from "../../lib/validation.ts";
import {
  array,
  boolean,
  constant,
  constants,
  date,
  decimal,
  default_value,
  number,
  object,
  optional,
  record,
  string,
  tagged_union,
  unknown,
} from "../../lib/validation.ts";
import { NumberColumn, StringColumn } from "../../sort/index.ts";

const query_column_type = constants(
  "bool",
  "date",
  "int",
  "object",
  "set",
  "str",
  "Amount",
  "Decimal",
  "Inventory",
  "Position",
);

/** The query result data columns can have one of these various types. */
type QueryColumnType = ValidationT<typeof query_column_type>;

interface QueryType {
  dtype: QueryColumnType;
  name: string;
}

const query_type = object({
  dtype: query_column_type,
  name: string,
});

const query_table_raw = object({
  types: array(query_type),
  rows: array(array(unknown)),
});

const optional_number_record = optional(record(decimal));

export class Inventory {
  readonly value: Record<string, number>;

  constructor(value: Record<string, number>) {
    this.value = value;
  }

  static validator: Validator<Inventory> = (json) =>
    optional_number_record(json).map((v) => new Inventory(v ?? {}));
}

export type QueryCell =
  | null
  | Amount
  | boolean
  | Date
  | number
  | Inventory
  | Position
  | string[]
  | string;

class StringSortedQueryColumn<
  D extends QueryColumnType,
  T,
> extends StringColumn<QueryCell[]> {
  readonly dtype: D;
  readonly validator: Validator<T>;
  readonly get: (row: readonly QueryCell[]) => T;

  constructor(
    dtype: D,
    name: string,
    index: number,
    validator: Validator<T>,
    str_value_for_sorting: (v: T) => string,
  ) {
    const get = (row: readonly QueryCell[]) => row[index] as T;
    super(name, (row) => str_value_for_sorting(get(row)));
    this.dtype = dtype;
    this.validator = validator;
    this.get = get;
  }
}

class NumberSortedQueryColumn<
  D extends QueryColumnType,
  T,
> extends NumberColumn<QueryCell[]> {
  readonly dtype: D;
  readonly validator: Validator<T>;
  readonly get: (row: readonly QueryCell[]) => T;

  constructor(
    dtype: D,
    name: string,
    index: number,
    validator: Validator<T>,
    num_value_for_sorting: (v: T) => number,
  ) {
    const get = (row: readonly QueryCell[]) => row[index] as T;
    super(name, (row) => num_value_for_sorting(get(row)));
    this.dtype = dtype;
    this.validator = validator;
    this.get = get;
  }
}

function get_query_column({ dtype, name }: QueryType, index: number) {
  switch (dtype) {
    case "bool":
      return new StringSortedQueryColumn(
        dtype,
        name,
        index,
        optional(boolean),
        (v) => v?.toString() ?? "",
      );
    case "date":
      return new NumberSortedQueryColumn(
        dtype,
        name,
        index,
        optional(date),
        (v) => (v == null ? 0 : +v),
      );
    case "int":
      return new NumberSortedQueryColumn(
        dtype,
        name,
        index,
        optional(number),
        (v) => v ?? 0,
      );
    case "Decimal":
      return new NumberSortedQueryColumn(
        dtype,
        name,
        index,
        optional(decimal),
        (v) => v ?? 0,
      );
    case "set":
      return new StringSortedQueryColumn(
        dtype,
        name,
        index,
        optional(array(string)),
        (v) => v?.join(",") ?? "",
      );
    case "object":
    case "str":
      return new StringSortedQueryColumn(
        dtype,
        name,
        index,
        default_value(string, () => ""),
        (v) => v,
      );
    case "Amount":
      return new NumberSortedQueryColumn(
        dtype,
        name,
        index,
        optional(Amount.validator),
        (v) => v?.num ?? 0,
      );
    case "Inventory":
      return new NumberSortedQueryColumn(
        dtype,
        name,
        index,
        Inventory.validator,
        (v) => sum(Object.values(v.value)),
      );
    case "Position":
      return new NumberSortedQueryColumn(
        dtype,
        name,
        index,
        optional(Position.validator),
        (v) => v?.units.num ?? 0,
      );
    default:
      return dtype;
  }
}

type QueryColumn = ReturnType<typeof get_query_column>;

/** The parsed and validated result for a query table result. */
export interface QueryResultTable {
  readonly t: "table";
  readonly columns: QueryColumn[];
  readonly rows: QueryCell[][];
}

/** The parsed and validated result for a query text result. */
interface QueryResultText {
  readonly t: "string";
  readonly contents: string;
}

export type QueryResult = QueryResultText | QueryResultTable;

export const query_table_validator: Validator<QueryResultTable> = (
  json: unknown,
) =>
  query_table_raw(json).and_then(({ types, rows }) => {
    const columns = types.map(get_query_column);
    const validators: Validator<QueryCell>[] = columns.map((c) => c.validator);

    const parsed_rows = collect(
      rows.map((row) =>
        collect(validators.map((validator, index) => validator(row[index]))),
      ),
    );

    return parsed_rows.map((r) => ({ t: "table", columns, rows: r }));
  });

export const query_validator: Validator<QueryResult> = tagged_union("t", {
  string: object({ t: constant("string"), contents: string }),
  table: query_table_validator,
});
