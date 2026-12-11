import type { Page } from "playwright-core";
import { expect, it, vi } from "vitest";
import { BilibiliAdapter } from "../../../../src/main/platforms/bilibili/BilibiliAdapter";
import type { Task, TaskTarget } from "../../../../src/shared/models";

const uploadUrl = "https://member.bilibili.com/platform/upload/video/frame";
const video = "/fixtures/video.mp4";
const task: Task = {
  id: "task",
  contentKind: "video",
  title: null,
  body: "投稿标题",
  images: [video],
  createdAt: "2026-12-11T00:00:00Z",
};
const target: TaskTarget = {
  id: "target",
  taskId: task.id,
  accountId: "account",
  identityId: "1",
  name: "账号",
  kind: "profile",
  status: "pending",
  error: null,
  url: null,
};

function editor() {
  const goto = vi.fn(async () => {});
  const setFiles = vi.fn(async () => {});
  const chooser = Promise.withResolvers<{ setFiles: typeof setFiles }>();
  const waitForEvent = vi.fn(() => chooser.promise);
  const clickUpload = vi.fn(async () => {
    chooser.resolve({ setFiles });
  });
  const uploader = { filter: vi.fn(() => ({ click: clickUpload })) };
  const title = { waitFor: vi.fn(), click: vi.fn(), fill: vi.fn() };
  const otherFields = { count: vi.fn(async () => 0) };
  const partition = { count: vi.fn(async () => 1), innerText: vi.fn(async () => "生活") };
  const submit = { count: vi.fn(async () => 1), isEnabled: vi.fn(async () => true) };
  const page = {
    goto,
    url: () => uploadUrl,
    waitForEvent,
    keyboard: { press: vi.fn() },
    locator: (selector: string) => {
      if (selector === ".upload-wrp .upload-area") return uploader;
      if (selector.startsWith("input")) return { first: () => title };
      if (selector.startsWith(".selected-item")) return { first: () => partition };
      if (selector.startsWith("button")) return { first: () => submit };
      return { first: () => otherFields };
    },
  } as unknown as Page;
  return {
    adapter: new BilibiliAdapter(async () => page),
    goto,
    uploader,
    clickUpload,
    setFiles,
    waitForEvent,
    title,
  };
}

it("waits for the Bilibili upload page and uses its visible upload control to select the video", async () => {
  const form = editor();

  await form.adapter.prepare(task, target);

  expect(form.goto).toHaveBeenCalledWith(uploadUrl, { waitUntil: "load", timeout: 90_000 });
  expect(form.uploader.filter).toHaveBeenCalledWith({ hasText: "上传视频" });
  expect(form.waitForEvent).toHaveBeenCalledWith("filechooser", { timeout: 30_000 });
  expect(form.goto).toHaveBeenCalledBefore(form.clickUpload);
  expect(form.waitForEvent).toHaveBeenCalledBefore(form.clickUpload);
  expect(form.clickUpload).toHaveBeenCalledBefore(form.setFiles);
  expect(form.setFiles).toHaveBeenCalledWith(video, { timeout: 30_000 });
  expect(form.setFiles).toHaveBeenCalledBefore(form.title.fill);
});

it("requests manual handling when Bilibili does not open the file chooser", async () => {
  const form = editor();
  form.waitForEvent.mockRejectedValueOnce(new Error("file chooser timeout"));

  await expect(form.adapter.prepare(task, target)).rejects.toThrow("未能通过 B 站投稿页选择视频");
  expect(form.setFiles).not.toHaveBeenCalled();
  expect(form.title.fill).not.toHaveBeenCalled();
});
