import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import LogicWrite from "../logicwrite.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <LogicWrite />
  </StrictMode>
);
