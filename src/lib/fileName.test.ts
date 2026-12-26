import { expect, test } from "vitest";
import { fileNameFor } from "./fileName";

test.each([
  ["Space Pirates", "Space Pirates.fountain"],
  ["Who? What?! WHERE?", "Who What ! WHERE.fountain"],
  ["Cats/Dogs: The Movie...", "Cats Dogs The Movie.fountain"],
  ["Pizza 🍕 Night", "Pizza 🍕 Night.fountain"],
  ["  ", "My script.fountain"],
  ["???", "My script.fountain"],
])("%s", (title, expected) => {
  expect(fileNameFor(title, "fountain")).toBe(expected);
});
