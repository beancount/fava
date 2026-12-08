import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { get as store_get } from "svelte/store";

import { LoadingState } from "../src/lib/loading-state.ts";

void test("LoadingState tracks a single promise", async () => {
  const state = new LoadingState();
  equal(store_get(state.is_loading), false);
  let resolve: (v: number) => void = () => undefined;
  const promise = new Promise<number>((r) => {
    resolve = r;
  });
  const result = state.await(promise);
  equal(store_get(state.is_loading), true);
  resolve(5);
  equal(await result, 5);
  equal(store_get(state.is_loading), false);
});

void test("LoadingState stays loading until all promises are done", async () => {
  const state = new LoadingState();
  const resolvers: (() => void)[] = [];
  const make = async () =>
    new Promise<void>((r) => {
      resolvers.push(r);
    });
  const first = state.await(make());
  const second = state.await(make());
  equal(store_get(state.is_loading), true);
  resolvers[0]?.();
  await first;
  equal(store_get(state.is_loading), true);
  resolvers[1]?.();
  await second;
  equal(store_get(state.is_loading), false);
});

void test("LoadingState.run calls the function and returns its result", async () => {
  const state = new LoadingState();
  let called = false;
  const result = state.run(async () => {
    called = true;
    return Promise.resolve("a");
  });
  equal(called, true);
  equal(store_get(state.is_loading), true);
  equal(await result, "a");
  equal(store_get(state.is_loading), false);
  equal(await state.run(() => 1), 1);
});

void test("LoadingState resets after rejection", async () => {
  const state = new LoadingState();
  await rejects(state.await(Promise.reject(new Error("fail"))), /fail/);
  equal(store_get(state.is_loading), false);
  await rejects(
    state.run(() => {
      throw new Error("sync");
    }),
    /sync/,
  );
  equal(store_get(state.is_loading), false);
});
