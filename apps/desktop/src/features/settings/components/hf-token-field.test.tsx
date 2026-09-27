import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { removeHfToken, saveHfToken } from "@/features/transcription/actions";
import { HfTokenField } from "./hf-token-field";

vi.mock("@/features/transcription/actions", () => ({
  saveHfToken: vi.fn(),
  removeHfToken: vi.fn(),
}));

const TOKEN = "hf_AbCdEf0123456789";

function renderField(savedInApp = false) {
  const onChanged = vi.fn();
  render(
    <HfTokenField
      status={{
        ok: savedInApp,
        detail: savedInApp ? "Saved in Windows Credential Manager" : "Not set",
        savedInApp,
        storeName: "Windows Credential Manager",
      }}
      onChanged={onChanged}
    />
  );
  return { onChanged, input: screen.getByLabelText("Hugging Face token") as HTMLInputElement };
}

beforeEach(() => {
  vi.mocked(saveHfToken).mockReset().mockResolvedValue(undefined);
  vi.mocked(removeHfToken).mockReset().mockResolvedValue(undefined);
});

describe("saving", () => {
  it("masks the input and names the credential store", () => {
    const { input } = renderField();
    expect(input.type).toBe("password");
    expect(screen.getByText(/Stored in Windows Credential Manager/)).toBeInTheDocument();
  });

  it("sends the token, then clears the only copy the page holds", async () => {
    const user = userEvent.setup();
    const { onChanged, input } = renderField();

    await user.type(input, TOKEN);
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(saveHfToken).toHaveBeenCalledWith(TOKEN);
    expect(input.value).toBe("");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("keeps the draft and shows the backend error when saving fails", async () => {
    vi.mocked(saveHfToken).mockRejectedValue("That does not look like a Hugging Face token");
    const user = userEvent.setup();
    const { onChanged, input } = renderField();

    await user.type(input, "not-a-token");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert")).toHaveTextContent("does not look like");
    expect(input.value).toBe("not-a-token");
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("disables Save until something is typed", () => {
    renderField();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});

describe("removing", () => {
  it("offers Remove only for a token the app stored", async () => {
    const user = userEvent.setup();
    const { onChanged } = renderField(true);

    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(removeHfToken).toHaveBeenCalledOnce();
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("has no Remove button when no token is stored", () => {
    renderField(false);
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
  });
});
