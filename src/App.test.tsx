import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "./i18n";
import App from "./App";

describe("CampusGPT app shell", () => {
  it("renders SHA College login screen with all 4 demo roles", () => {
    render(<App />);
    expect(screen.getByText("CampusGPT")).toBeInTheDocument();
    expect(screen.getByText(/Arun Kumar R/i)).toBeInTheDocument();
    expect(screen.getByText(/Prof\. Karthik Raman/i)).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Meenakshi Sundaram/i)).toBeInTheDocument();
    expect(screen.getByText(/Office Admin \(ADMIN\)/i)).toBeInTheDocument();
  });
});
