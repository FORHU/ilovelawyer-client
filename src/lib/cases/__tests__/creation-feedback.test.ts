import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { useSession, type SessionUser } from "@/lib/auth/session";
import { useFailedUploads } from "@/lib/failed-uploads";
import { setCurrentLang } from "@/lib/i18n/translate";
import { useApp } from "@/lib/store";
import { useToasts } from "@/lib/toast";
import { useCreateCaseFromWizard } from "../new-case";

const { submit, upload, navigate } = vi.hoisted(() => ({
  submit: vi.fn(), upload: vi.fn(), navigate: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: navigate }) }));
vi.mock("@/lib/cases/queries", () => ({
  useCreateCaseMutation: () => ({ mutateAsync: submit }),
  useUploadAll: () => upload,
}));
vi.mock("@/lib/consent/kr-ai-query", () => ({ useKrAiTransferNotice: () => ({}) }));
vi.mock("@/lib/consent/sensitive-info", () => ({ useSensitiveInfoGate: () => async () => true }));

const user: SessionUser = { id: "account-a", role: "USER", username: "replay", email: "user@example.test", name: null };
const file = new File(["fixture"], "receipt.pdf");

function createCase(mode: "form" | "chat") {
  let wizard!: ReturnType<typeof useCreateCaseFromWizard>;
  function Screen() {
    wizard = useCreateCaseFromWizard();
    return null;
  }
  renderToString(createElement(Screen));
  return wizard.create(mode);
}

beforeEach(() => {
  vi.resetAllMocks();
  setCurrentLang("en");
  useSession.getState().setSession(user, "token");
  useApp.getState().claimFor(user.id);
  useFailedUploads.setState({ files: {} });
  useToasts.setState({ toasts: [] });
  submit.mockResolvedValue({ id: "case-a", credits: 25 });
  upload.mockResolvedValue([]);
});

it.each([
  ["form", "Your case is created."],
  ["chat", "Your case is created with 25 chat credits."],
] as const)("queues the %s confirmation before navigating", async (mode, title) => {
  navigate.mockImplementation(() => expect(useToasts.getState().toasts).toMatchObject([{ title, tone: "success" }]));
  await createCase(mode);
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/cases/case-a");
});

it("keeps failed filenames in the Korean description for the same account only", async () => {
  setCurrentLang("ko");
  upload.mockResolvedValue([file, new File([], "notice.pdf")]);
  await createCase("form");
  useApp.getState().claimFor(user.id);
  expect(useToasts.getState().toasts).toMatchObject([{
    tone: "error",
    title: "사건을 만들었지만 파일 2개를 업로드하지 못했습니다.",
    description: "receipt.pdf, notice.pdf. 문서에서 다시 업로드할 수 있습니다.",
    durationMs: 15_000,
  }]);
  useApp.getState().claimFor("account-b");
  expect(useToasts.getState().toasts).toEqual([]);
});

it("clears an undismissed confirmation on logout", async () => {
  await createCase("form");
  useApp.getState().signOut();
  expect(useToasts.getState().toasts).toEqual([]);
});

it("discards an upload completion after an account switch", async () => {
  upload.mockImplementation(async () => {
    useSession.getState().setSession({ ...user, id: "account-b" }, "new-token");
    useApp.getState().claimFor("account-b");
    return [file];
  });
  await createCase("form");
  expect(useToasts.getState().toasts).toEqual([]);
  expect(useFailedUploads.getState().files).toEqual({});
  expect(navigate).not.toHaveBeenCalled();
});

it("discards an upload completion when sign-out clears local data", async () => {
  upload.mockImplementation(async () => {
    useApp.getState().signOut();
    return [file];
  });
  await createCase("form");
  expect(useToasts.getState().toasts).toEqual([]);
  expect(useFailedUploads.getState().files).toEqual({});
  expect(navigate).not.toHaveBeenCalled();
});

it("leaves the wizard in place on a failed create", async () => {
  submit.mockRejectedValue(new Error("Synthetic rejection"));
  await createCase("form");
  expect(useToasts.getState().toasts).toEqual([]);
  expect(upload).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});
