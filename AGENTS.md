# AGENTS.md — Functional Programming Guidelines

Favour a functional programming style when writing or modifying Python and JavaScript code in this project. Prefer patterns that improve clarity and reliability. When a simpler or more idiomatic approach is clearer, use it and note the trade-off in a comment. When in doubt between a clever functional pattern and a readable one, always choose the readable one.

---

## Core Principles

Apply these consistently across all code you write or suggest:

- **Prefer pure functions.** Functions must depend only on their inputs and return a value without modifying external state or producing side effects.
- **Avoid mutation.** Do not modify variables, objects, or arrays in place. Create and return new values instead.
- **Keep functions small and composable.** Each function should do one thing. Build complex behaviour by composing simpler functions.
- **Be declarative.** Prefer expressions over statements. Describe *what* should happen, not *how* to do it step by step.
- **Avoid shared mutable state.** Do not rely on global variables or object properties that change over time.

---

## Python Guidelines

### Use `map`, `filter`, and comprehensions over imperative loops

Express data transformations declaratively. Do not build results by appending to a list inside a loop.

```python
# Preferred
squares = [x ** 2 for x in numbers if x > 0]

# Avoid
squares = []
for x in numbers:
    if x > 0:
        squares.append(x ** 2)
```

### Write pure functions

A function must take explicit inputs and return a value. It must not modify its arguments or anything outside its own scope.

```python
# Preferred — pure, no side effects
def apply_discount(price: float, discount: float) -> float:
    return price * (1 - discount)

# Avoid — mutates external state
def apply_discount(item):
    item["price"] *= 0.9  # modifies in place
```

### Use immutable data structures where possible

Prefer tuples over lists when data should not change. Use `dataclasses` with `frozen=True` for immutable value objects.

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Point:
    x: float
    y: float
```

### Avoid classes for stateless logic

Do not create a class solely to group utility functions. Use module-level functions instead. This guideline targets classes that exist purely as namespaces — it does not prohibit classes with legitimate purpose. Subclassing exceptions, using `dataclasses`, and implementing context managers are all fine.

```python
# Fine — a named exception type is a legitimate class
class ValidationError(ValueError):
    pass

# Avoid — a class used purely as a namespace for utility functions
class StringUtils:
    @staticmethod
    def slugify(text: str) -> str:
        return text.lower().replace(" ", "-")

# Prefer this instead
def slugify(text: str) -> str:
    return text.lower().replace(" ", "-")
```

### Always use type hints

All function parameters and return values must have type hints.

```python
def format_name(first: str, last: str) -> str:
    return f"{first} {last}"
```

### Prefer `match`/`case` over chains of `if/elif` (Python 3.10+)

Use `match`/`case` when branching on a single value with three or more cases. It is more readable than a chain of `if/elif` blocks.

```python
match status:
    case "active":
        return process_active(record)
    case "archived":
        return process_archived(record)
    case _:
        return handle_unknown(record)
```

### Use generators only for large or file-based data

Default to list comprehensions. Use `yield` only when loading an entire dataset into memory is impractical — for example, when reading a large file line by line.

```python
from collections.abc import Iterator

def read_records(filepath: str) -> Iterator[dict[str, str]]:
    with open(filepath) as f:
        for line in f:
            yield parse(line.strip())
```

### Do not generate custom decorators unless genuinely necessary

Do not write a custom decorator unless the same wrapping behaviour is needed in three or more places. Use a helper function instead. When a custom decorator is warranted, use `functools.wraps`.

```python
from collections.abc import Callable
from functools import wraps
from typing import ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")

def log_call(func: Callable[P, R]) -> Callable[P, R]:
    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print(f"Calling {func.__name__}")
        return func(*args, **kwargs)
    return wrapper

@log_call
def process(record: dict[str, str]) -> dict[str, str]:
    ...
```

---

## JavaScript Guidelines

### Use `const` by default; avoid `let` and never use `var`

Declare all variables with `const`. Only use `let` when reassignment is genuinely required by the logic. Never use `var`.

```js
// Preferred
const sum = (acc, price) => acc + price;
const total = prices.reduce(sum, 0);

// Avoid
let total = 0;
for (let i = 0; i < prices.length; i++) {
    total += prices[i];
}
```

### Use `map`, `filter`, and `reduce` over imperative loops

Chain array methods to express transformations as pipelines.

```js
// Preferred
const isActive = item => item.active;
const getPrice = item => item.price;

const activePrices = items.filter(isActive).map(getPrice);

// Avoid
const activePrices = [];
for (const item of items) {
    if (item.active) activePrices.push(item.price);
}
```

### Do not mutate objects or arrays

Use the spread operator to produce new values rather than modifying originals.

```js
// Updating a property
const updated = { ...user, name: "New Name" };

// Adding to an array
const appended = [...items, newItem];

// Removing a key
const { password, ...safeUser } = user;

// Avoid
user.name = "New Name";
items.push(newItem);
```

### Write small, composable arrow functions

Keep functions short and single-purpose. Build more complex behaviour by combining simple functions rather than writing one large function that does everything.

```js
const double = x => x * 2;
const isEven = x => x % 2 === 0;
const doubleEvens = numbers => numbers.filter(isEven).map(double);
```

### Keep side effects out of logic functions

Do not modify arguments, write to the DOM, or call APIs inside functions that transform data. Isolate side effects at the edges of the application. In React, use `useEffect` as the designated place for side effects such as data fetching, subscriptions, and DOM updates.

```js
// Preferred — pure transformation
const formatUser = user => ({ ...user, name: user.name.trim().toLowerCase() });

// Avoid — side effect inside a logic function
const formatUser = user => {
    user.name = user.name.trim().toLowerCase(); // mutates input
    return user;
};
```

### Use optional chaining and nullish coalescing over defensive checks

Do not write nested `if` checks to guard against `null` or `undefined`. Use `?.` to safely access nested properties and `??` to provide a default value.

```js
const city = user?.address?.city ?? "Unknown";
```

### Prefer `switch` over long `if/else` chains

Use `switch` when branching on a single value with three or more cases.

```js
switch (status) {
    case "active":
        return processActive(record);
    case "archived":
        return processArchived(record);
    default:
        return handleUnknown(record);
}
```

### Use destructuring to extract values cleanly

Pull values out of objects and arrays at the point of use rather than accessing properties repeatedly. This makes the data a function depends on explicit and keeps assignments immutable.

```js
// In function parameters
const formatAddress = ({ street, city, postcode }) =>
  `${street}, ${city}, ${postcode}`;

// Array destructuring
const [first, ...rest] = items;

// Renaming and defaults
const { name: username = "Anonymous", role = "viewer" } = user;
```

### Separate async fetching from data transformation

Keep `async` functions as thin wrappers around I/O. Delegate all data shaping to pure functions.

```js
// Pure transformation
const toUserSummary = ({ id, name, email }) => ({ id, name, email });

// Async boundary
const fetchUserSummary = async (userId) => {
  const response = await fetch(`/api/users/${userId}`);
  const data = await response.json();
  return toUserSummary(data);
};
```

Use `.then()` for simple pipelines where it reads more clearly than `async/await`:

```js
const getUserName = userId =>
  fetch(`/api/users/${userId}`)
    .then(res => res.json())
    .then(user => user.name);
```

### Do not use `this` in functional code

Use plain functions with explicit arguments. If a framework requires `this`, keep that code away from pure logic.

```js
// Avoid
const formatter = {
  prefix: "Hello",
  greet(name) { return `${this.prefix}, ${name}`; }
};

// Preferred
const greet = (prefix, name) => `${prefix}, ${name}`;
```

### Name intermediate functions rather than chaining anonymous ones

Assign named functions to variables before using them in a pipeline. This makes each step self-documenting and easier to test in isolation.

```js
// Preferred — each step is named and testable
const isActive = user => user.active;
const getName = user => user.name;

const activeNames = users.filter(isActive).map(getName);

// Avoid
const activeNames = users.filter(u => u.active).map(u => u.name);
```

---

## What to Avoid

| Pattern | Prefer Instead |
|---|---|
| Mutating function arguments | Return new values |
| `for` / `while` loops for data transformation | `map`, `filter`, `reduce`, comprehensions |
| Global or shared mutable state | Pass data explicitly as function arguments |
| Classes with mutable internal state for logic | Pure functions and immutable data |
| Functions that both compute and produce side effects | Separate pure logic from side-effectful orchestration |
| `var` in JavaScript | `const` (or `let` only when reassignment is genuinely required) |
| Long, multi-purpose functions | Small, single-responsibility functions |
| `this` in functional JS code | Explicit function arguments |

---

## Allowed Exceptions

Functional purity is a guide, not an absolute rule. The following are acceptable:

- **I/O operations** (file reads, HTTP requests, database queries) — isolate at the boundary of the application.
- **Logging** — acceptable as a controlled side effect.
- **Performance-critical loops** — if a functional approach is a measurable bottleneck, an imperative alternative is acceptable with a comment explaining why.
- **Framework conventions** — Flask's request-scoped globals (`g`, `current_app`, `request`) are framework-provided and should be used as intended, even though they represent shared mutable state. In React, local component state via `useState` and `useReducer` is idiomatic and should be used as intended.

When deviating from these guidelines, add a brief comment explaining why.
