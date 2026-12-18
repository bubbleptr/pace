import { describe, expect, it } from "vitest";
import type { AgentRuntimeEvent } from "@pace/core";
import type { PiQueuedMessage } from "../runtime/pi-runtime-bridge";
import { createSessionProjection, type SessionStatus } from "./session-projection";
import {
  applyAgentRuntimeEvent,
  createSessionRuntimeModel,
  type SessionRuntimeModel,
} from "./session-runtime-model";
import {
  liveMessagesFromProjection,
  liveMessagesFromRuntimeModel,
} from "./live-chat-model";

// The queued follow-up bridge bubble (DF-005A): while a consumed follow-up is
// `processing`, chat renders it as a user message. It must sit at its
// consumption time — later exchanges never push it to the bottom.

const piSessionId = "ps";
const initialPrompt = "first prompt";

function applyAll(
  model: SessionRuntimeModel,
  entries: Array<{ seq: number; timestamp: string; event: AgentRuntimeEvent }>,
): SessionRuntimeModel {
  return entries.reduce(
    (current, entry) => applyAgentRuntimeEvent(current, entry),
    model,
  );
}

function runEvents(
  runIndex: number,
  startSeq: number,
  answer: string,
  startTime: string,
  { closeRun = true }: { closeRun?: boolean } = {},
): Array<{ seq: number; timestamp: string; event: AgentRuntimeEvent }> {
  const runId = `${piSessionId}:run-${runIndex}`;
  const turnId = `${runId}:turn-1`;
  const messageId = `${turnId}:msg-1`;
  const partId = `${messageId}:part-0`;
  const at = (offsetSeconds: number) =>
    new Date(Date.parse(startTime) + offsetSeconds * 1_000).toISOString();

  const events = [
    {
      seq: startSeq,
      timestamp: at(0),
      event: { type: "run", runId, phase: "start", trigger: "prompt", surface: "hidden", origin: "sdk" } as AgentRuntimeEvent,
    },
    {
      seq: startSeq + 1,
      timestamp: at(0.1),
      event: { type: "turn", runId, turnId, phase: "start", surface: "hidden", origin: "sdk" } as AgentRuntimeEvent,
    },
    {
      seq: startSeq + 2,
      timestamp: at(0.2),
      event: { type: "message", runId, turnId, messageId, role: "assistant", phase: "start", surface: "chat", origin: "sdk" } as AgentRuntimeEvent,
    },
    {
      seq: startSeq + 3,
      timestamp: at(0.3),
      event: { type: "message_part", runId, turnId, messageId, partId, partType: "text", phase: "update", bodyMode: "delta", body: answer, surface: "chat", origin: "sdk" } as AgentRuntimeEvent,
    },
    {
      seq: startSeq + 4,
      timestamp: at(0.4),
      event: { type: "message", runId, turnId, messageId, role: "assistant", phase: "end", surface: "chat", origin: "sdk" } as AgentRuntimeEvent,
    },
  ];

  if (closeRun) {
    events.push({
      seq: startSeq + 5,
      timestamp: at(0.5),
      event: { type: "run", runId, phase: "end", trigger: "prompt", outcome: "completed", surface: "hidden", origin: "sdk" } as AgentRuntimeEvent,
    });
  }

  return events;
}

function processingFollowUp(
  overrides: Partial<PiQueuedMessage> = {},
): PiQueuedMessage {
  return {
    id: "queued-1",
    piSessionId,
    body: "先不要修改代码",
    status: "processing",
    createdAt: "2026-07-02T10:00:04.600Z",
    processingStartedAt: "2026-07-02T10:00:04.600Z",
    ...overrides,
  };
}

function projectionFixture(
  model: SessionRuntimeModel,
  queuedMessages: PiQueuedMessage[],
  {
    initial = initialPrompt,
    status = "completed",
  }: { initial?: string; status?: SessionStatus } = {},
) {
  const projection = createSessionProjection({
    id: "session-1",
    projectId: "project-1",
    initialPrompt: initial,
    createdAt: "2026-07-02T10:00:00.000Z",
  });

  return { ...projection, status, runtimeModel: model, queuedMessages };
}

function modelWithTwoRuns() {
  return applyAll(createSessionRuntimeModel(), [
    ...runEvents(1, 1, "answer one", "2026-07-02T10:00:01.000Z"),
    ...runEvents(2, 7, "answer two", "2026-07-02T10:00:06.000Z"),
  ]);
}

describe("liveMessagesFromRuntimeModel queued follow-up bridge", () => {
  it("places the bridge bubble at the consumption time instead of the end of the conversation", () => {
    const projection = projectionFixture(modelWithTwoRuns(), [
      processingFollowUp({ processingStartedAt: "2026-07-02T10:00:05.500Z" }),
    ]);

    const messages = liveMessagesFromRuntimeModel(projection);

    expect(messages?.map((message) => message.id)).toEqual([
      "session-1-initial-prompt",
      `${piSessionId}:run-1:turn-1:msg-1`,
      "queued-processing-queued-1",
      `${piSessionId}:run-2:turn-1:msg-1`,
    ]);
    expect(messages?.[2]).toMatchObject({ role: "user", body: "先不要修改代码" });
  });

  it("keeps the bridge bubble above the reply it interrupted while the turn was streaming", () => {
    const model = applyAll(createSessionRuntimeModel(), [
      ...runEvents(1, 1, "answer one", "2026-07-02T10:00:01.000Z", { closeRun: false }),
      ...runEvents(2, 7, "answer two", "2026-07-02T10:00:06.000Z", { closeRun: false }),
    ]);
    const projection = projectionFixture(
      model,
      [processingFollowUp({ processingStartedAt: "2026-07-02T10:00:04.600Z" })],
      { status: "running" },
    );

    const messages = liveMessagesFromRuntimeModel(projection);

    expect(messages?.map((message) => message.id)).toEqual([
      "session-1-initial-prompt",
      `${piSessionId}:run-1:turn-1:msg-1`,
      "queued-processing-queued-1",
      `${piSessionId}:run-2:turn-1:msg-1`,
    ]);
  });

  it("places each of several consumed follow-ups at its own consumption time", () => {
    const model = applyAll(createSessionRuntimeModel(), [
      ...runEvents(1, 1, "answer one", "2026-07-02T10:00:01.000Z"),
      ...runEvents(2, 7, "answer two", "2026-07-02T10:00:06.000Z"),
      ...runEvents(3, 13, "answer three", "2026-07-02T10:00:11.000Z"),
    ]);
    const projection = projectionFixture(model, [
      processingFollowUp({
        id: "queued-2",
        body: "第二个问题",
        processingStartedAt: "2026-07-02T10:00:08.500Z",
      }),
      processingFollowUp({
        processingStartedAt: "2026-07-02T10:00:05.500Z",
      }),
    ]);

    const messages = liveMessagesFromRuntimeModel(projection);

    expect(messages?.map((message) => message.id)).toEqual([
      "session-1-initial-prompt",
      `${piSessionId}:run-1:turn-1:msg-1`,
      "queued-processing-queued-1",
      `${piSessionId}:run-2:turn-1:msg-1`,
      "queued-processing-queued-2",
      `${piSessionId}:run-3:turn-1:msg-1`,
    ]);
  });

  it("still skips the bridge bubble when the chat already shows the same body", () => {
    const projection = projectionFixture(
      modelWithTwoRuns(),
      [processingFollowUp({ body: initialPrompt })],
    );

    const messages = liveMessagesFromRuntimeModel(projection);

    expect(messages?.map((message) => message.id)).toEqual([
      "session-1-initial-prompt",
      `${piSessionId}:run-1:turn-1:msg-1`,
      `${piSessionId}:run-2:turn-1:msg-1`,
    ]);
  });

  it("appends at the end when no consumption time was recorded (legacy projections)", () => {
    const projection = projectionFixture(modelWithTwoRuns(), [
      processingFollowUp({ processingStartedAt: undefined }),
    ]);

    const messages = liveMessagesFromRuntimeModel(projection);

    expect(messages?.map((message) => message.id)).toEqual([
      "session-1-initial-prompt",
      `${piSessionId}:run-1:turn-1:msg-1`,
      `${piSessionId}:run-2:turn-1:msg-1`,
      "queued-processing-queued-1",
    ]);
  });
});

describe("liveMessagesFromProjection queued follow-up bridge", () => {
  it("inserts the bridge bubble between legacy events by consumption time", () => {
    const projection = projectionFixture(createSessionRuntimeModel(), [
      processingFollowUp({ processingStartedAt: "2026-07-02T10:00:03.000Z" }),
    ]);
    projection.runtimeEvents = [
      {
        id: "e1",
        piSessionId,
        kind: "message",
        role: "user",
        body: "first",
        timestamp: "2026-07-02T10:00:01.000Z",
      },
      {
        id: "e2",
        piSessionId,
        kind: "message",
        role: "assistant",
        body: "answer one",
        timestamp: "2026-07-02T10:00:02.000Z",
      },
      {
        id: "e3",
        piSessionId,
        kind: "message",
        role: "user",
        body: "second",
        timestamp: "2026-07-02T10:00:05.000Z",
      },
      {
        id: "e4",
        piSessionId,
        kind: "message",
        role: "assistant",
        body: "answer two",
        timestamp: "2026-07-02T10:00:06.000Z",
      },
    ];

    const messages = liveMessagesFromProjection(projection);

    expect(messages.map((message) => message.id)).toEqual([
      "session-1-initial-prompt",
      "e1",
      "e2",
      "queued-processing-queued-1",
      "e3",
      "e4",
    ]);
  });
});
