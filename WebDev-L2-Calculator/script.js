"use strict";

/* =====================================================
   CALCULATOR: custom expression parser (no eval())
   Flow: typed text -> tokenize -> shunting-yard -> evaluate
   ===================================================== */

/* ---------- 1. Grab elements from the page ---------- */
const expressionEl = document.getElementById("expression");
const resultEl     = document.getElementById("result");
const historyList  = document.getElementById("history-list");
const clearHistoryBtn = document.getElementById("clear-history");
const themeToggle  = document.getElementById("theme-toggle");

/* ---------- 2. State (what the calculator remembers) ---------- */
let expr = "";              // internal form, e.g. "5+3*2" (uses + - * /)
let justEvaluated = false;  // true right after pressing "="
let errorMsg = "";          // non-empty when showing an error
let history = [];           // [{ exp: "5 + 3 × 2", res: "11" }, ...]

const MAX_LENGTH = 30;
const MAX_HISTORY = 20;
const OPERATORS = ["+", "-", "*", "/"];
const PRECEDENCE = { "+": 1, "-": 1, "*": 2, "/": 2 };

const isOperator = (ch) => OPERATORS.includes(ch);

/* =====================================================
   PART A: THE MATH ENGINE
   ===================================================== */

/* Step 1: Tokenizer. Turns "5+3*2" into [5, "+", 3, "*", 2].
   A "-" at the start or right after an operator is a negative sign,
   not subtraction (so "-5+2" and "3*-2" work). */
function tokenize(text) {
  const tokens = [];
  let num = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isDigit = ch >= "0" && ch <= "9";

    if (isDigit || ch === ".") {
      num += ch;
    } else if (
      ch === "-" && num === "" &&
      (tokens.length === 0 || isOperator(tokens[tokens.length - 1]))
    ) {
      num = "-"; // negative sign
    } else if (isOperator(ch)) {
      if (num === "" || num === "-") throw new Error("Invalid");
      tokens.push(parseFloat(num));
      num = "";
      tokens.push(ch);
    } else {
      throw new Error("Invalid");
    }
  }

  if (num === "" || num === "-") throw new Error("Invalid");
  tokens.push(parseFloat(num));
  return tokens;
}

/* Step 2: Shunting-yard algorithm (Dijkstra).
   Reorders tokens so higher-precedence operators (* /) are
   done before lower ones (+ -).
   [5, "+", 3, "*", 2]  ->  [5, 3, 2, "*", "+"]  (postfix / RPN) */
function toPostfix(tokens) {
  const output = [];
  const stack = [];

  for (const token of tokens) {
    if (typeof token === "number") {
      output.push(token);
    } else {
      while (
        stack.length &&
        PRECEDENCE[stack[stack.length - 1]] >= PRECEDENCE[token]
      ) {
        output.push(stack.pop());
      }
      stack.push(token);
    }
  }
  while (stack.length) output.push(stack.pop());
  return output;
}

/* Step 3: Evaluate the postfix list using a stack. */
function evaluatePostfix(postfix) {
  const stack = [];

  for (const token of postfix) {
    if (typeof token === "number") {
      stack.push(token);
    } else {
      const b = stack.pop();
      const a = stack.pop();
      switch (token) {
        case "+": stack.push(a + b); break;
        case "-": stack.push(a - b); break;
        case "*": stack.push(a * b); break;
        case "/":
          if (b === 0) throw new Error("DIV0"); // division by zero
          stack.push(a / b);
          break;
      }
    }
  }
  return stack[0];
}

function calculate(text) {
  return evaluatePostfix(toPostfix(tokenize(text)));
}

/* Fix floating-point noise: 0.1 + 0.2 = 0.30000000000000004 -> "0.3" */
function formatNumber(value) {
  if (!Number.isFinite(value)) throw new Error("Invalid");
  return String(parseFloat(value.toPrecision(12)));
}

/* =====================================================
   PART B: DISPLAY
   ===================================================== */

/* Internal "5+3*2" -> pretty "5 + 3 × 2" */
function prettyExpr(text) {
  const symbols = { "+": "+", "-": "−", "*": "×", "/": "÷" };
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isSign = ch === "-" && (i === 0 || isOperator(text[i - 1]));
    if (isOperator(ch) && !isSign) out += " " + symbols[ch] + " ";
    else if (isSign) out += "−";
    else out += ch;
  }
  return out;
}

function render(topLine = "") {
  expressionEl.textContent = topLine;
  if (errorMsg) {
    resultEl.textContent = errorMsg;
    resultEl.classList.add("error");
  } else {
    resultEl.textContent = expr === "" ? "0" : prettyExpr(expr);
    resultEl.classList.remove("error");
  }
}

/* =====================================================
   PART C: BUTTON ACTIONS
   ===================================================== */

/* If an error is showing, wipe it before the next input */
function clearErrorIfAny() {
  if (errorMsg) {
    errorMsg = "";
    expr = "";
    justEvaluated = false;
  }
}

/* The number currently being typed (after the last operator) */
function currentNumber() {
  return expr.split(/[+\-*/]/).pop();
}

function inputNumber(digit) {
  clearErrorIfAny();
  if (justEvaluated) { expr = ""; justEvaluated = false; }
  if (expr.length >= MAX_LENGTH) return;

  // Avoid numbers like "007": replace a lone 0
  if (currentNumber() === "0") expr = expr.slice(0, -1);
  expr += digit;
  render();
}

function inputDecimal() {
  clearErrorIfAny();
  if (justEvaluated) { expr = ""; justEvaluated = false; }
  if (expr.length >= MAX_LENGTH) return;

  if (currentNumber().includes(".")) return;          // only one "." per number
  if (expr === "" || isOperator(expr.slice(-1))) expr += "0"; // ".5" -> "0.5"
  expr += ".";
  render();
}

function inputOperator(op) {
  clearErrorIfAny();

  if (justEvaluated) {
    if (/e/i.test(expr)) return;   // huge result in scientific notation: don't chain
    justEvaluated = false;         // keep using the result: "11" then "+" -> "11+"
  }

  if (expr === "") {
    if (op === "-") { expr = "-"; render(); } // allow a negative first number
    return;
  }
  if (expr === "-") return;

  if (isOperator(expr.slice(-1))) {
    expr = expr.slice(0, -1) + op;  // pressed two operators: replace the old one
  } else {
    if (expr.length >= MAX_LENGTH) return;
    expr += op;
  }
  render();
}

function clearAll() {
  expr = "";
  errorMsg = "";
  justEvaluated = false;
  render();
}

function backspace() {
  if (errorMsg || justEvaluated) { clearAll(); return; }
  expr = expr.slice(0, -1);
  render();
}

function equals() {
  if (errorMsg) return;

  // Ignore a trailing operator: "5+" -> "5"
  let text = expr;
  while (text && isOperator(text.slice(-1))) text = text.slice(0, -1);
  if (text === "" || text === "-") return;

  try {
    const result = formatNumber(calculate(text));
    const pretty = prettyExpr(text);
    const hasOperator = /[+\-*/]/.test(text.slice(1));

    if (hasOperator) addHistory(pretty, result);

    expr = result;
    justEvaluated = true;
    render(pretty + " =");
  } catch (err) {
    errorMsg = err.message === "DIV0" ? "Cannot divide by 0" : "Error";
    render();
  }
}

/* =====================================================
   PART D: HISTORY (saved in the browser)
   ===================================================== */

function addHistory(exp, res) {
  history.unshift({ exp, res });
  if (history.length > MAX_HISTORY) history.pop();
  saveHistory();
  renderHistory();
}

function renderHistory() {
  historyList.textContent = "";

  if (history.length === 0) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "No calculations yet";
    historyList.appendChild(empty);
    return;
  }

  history.forEach((item) => {
    const li = document.createElement("li");

    const exp = document.createElement("span");
    exp.className = "h-exp";
    exp.textContent = item.exp + " =";

    const res = document.createElement("span");
    res.className = "h-res";
    res.textContent = item.res;

    li.append(exp, res);

    // Click a history item to reuse its result
    li.addEventListener("click", () => {
      if (/e/i.test(item.res)) return;
      errorMsg = "";
      expr = item.res;
      justEvaluated = false;
      render();
    });

    historyList.appendChild(li);
  });
}

function saveHistory() {
  try { localStorage.setItem("calc-history", JSON.stringify(history)); } catch (e) {}
}

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem("calc-history"));
    if (Array.isArray(saved)) history = saved;
  } catch (e) {}
}

clearHistoryBtn.addEventListener("click", () => {
  history = [];
  saveHistory();
  renderHistory();
});

/* =====================================================
   PART E: CONNECT BUTTONS (event listeners, no inline onclick)
   ===================================================== */

document.querySelectorAll("[data-number]").forEach((btn) => {
  btn.addEventListener("click", () => inputNumber(btn.dataset.number));
});

document.querySelectorAll("[data-operator]").forEach((btn) => {
  btn.addEventListener("click", () => inputOperator(btn.dataset.operator));
});

document.querySelectorAll("[data-action]").forEach((btn) => {
  btn.addEventListener("click", () => {
    switch (btn.dataset.action) {
      case "clear":     clearAll(); break;
      case "backspace": backspace(); break;
      case "decimal":   inputDecimal(); break;
      case "equals":    equals(); break;
    }
  });
});

/* ---------- Keyboard support ---------- */
document.addEventListener("keydown", (e) => {
  const key = e.key;

  if (key >= "0" && key <= "9") { inputNumber(key); }
  else if (key === ".")          { inputDecimal(); }
  else if (isOperator(key))      { e.preventDefault(); inputOperator(key); }
  else if (key === "Enter" || key === "=") { e.preventDefault(); equals(); }
  else if (key === "Backspace")  { backspace(); }
  else if (key === "Escape" || key.toLowerCase() === "c") { clearAll(); }
});

/* =====================================================
   PART F: DARK / LIGHT THEME
   ===================================================== */

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
}

themeToggle.addEventListener("click", () => {
  const next =
    document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem("calc-theme", next); } catch (e) {}
});

function loadTheme() {
  let theme = null;
  try { theme = localStorage.getItem("calc-theme"); } catch (e) {}
  if (!theme) {
    theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  applyTheme(theme);
}

/* ---------- Start the app ---------- */
loadTheme();
loadHistory();
renderHistory();
render();