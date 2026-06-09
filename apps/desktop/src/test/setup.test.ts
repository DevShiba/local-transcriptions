describe("vitest setup", () => {
  it("globals and jest-dom matchers are available", () => {
    const el = document.createElement("div");
    el.textContent = "hello";
    document.body.appendChild(el);
    expect(el).toBeInTheDocument();
    expect(el).toHaveTextContent("hello");
    document.body.removeChild(el);
  });
});
