"""Math105 Calculus 1, Session 5. Code lab: teach Python the rules.

A dual number Dual(v, d) carries a value v and a derivative d. Every
operation combines the pairs with a differentiation rule, so evaluating
f(Dual(x, 1)) returns (f(x), f'(x)) exactly, without any limit or small h.
This is forward-mode automatic differentiation.

Your job: fill in the six TODOs below (each is 1-3 lines), then run

    python3 derivlab.py

and watch the tests turn from "not done yet" to PASS. No installation
needed beyond Python 3 (Google Colab works too: upload this file, then
run `!python derivlab.py`). The optional plot() needs matplotlib.

Rules of the game: use only the differentiation rules from class. No
finite differences inside the Dual class: central() is only for checking.

Extensions (fast pairs, or the homework bonus):
  * write tan, and check that tan'(x) = 1 + tan(x)**2;
  * call plot(f, a, b, x0) for your own function and look at f, f' and the
    tangent line; then add a matplotlib Slider that moves x0;
  * why does derivative(lambda x: x**x, 2.0) fail, and how does
    exp(x * log(x)) avoid the problem? (Session 6: logarithmic
    differentiation.)
"""

import math


class Dual:
    """A pair (value, derivative with respect to x)."""

    def __init__(self, v, d=0.0):
        self.v = float(v)
        self.d = float(d)

    def __repr__(self):
        return f"Dual(v={self.v:.6g}, d={self.d:.6g})"

    @staticmethod
    def lift(other):
        """A plain number is a constant: derivative 0."""
        return other if isinstance(other, Dual) else Dual(other, 0.0)

    # ---- sum rule (given) -------------------------------------------------
    def __add__(self, other):
        o = Dual.lift(other)
        return Dual(self.v + o.v, self.d + o.d)

    __radd__ = __add__

    def __neg__(self):
        return Dual(-self.v, -self.d)

    def __sub__(self, other):
        return self + (-Dual.lift(other))

    def __rsub__(self, other):
        return Dual.lift(other) - self

    # ---- TODO 1: product rule (uw)' = u'w + uw' ----------------------------
    def __mul__(self, other):
        o = Dual.lift(other)
        raise NotImplementedError("TODO 1: product rule")

    __rmul__ = __mul__

    # ---- TODO 2: quotient rule (u/w)' = (u'w - uw') / w^2 ------------------
    def __truediv__(self, other):
        o = Dual.lift(other)
        raise NotImplementedError("TODO 2: quotient rule")

    def __rtruediv__(self, other):
        return Dual.lift(other) / self

    # ---- TODO 3: power rule + chain, constant exponent n --------------------
    # (u^n)' = n u^(n-1) u'
    def __pow__(self, n):
        if isinstance(n, Dual):
            raise TypeError("only constant exponents: use exp(n * log(u)) instead")
        raise NotImplementedError("TODO 3: power rule")


# ---- chain rule: (F(u))' = F'(u) * u' ---------------------------------------
def sin(u):
    """Given as the model: (sin u)' = cos(u) * u'."""
    u = Dual.lift(u)
    return Dual(math.sin(u.v), math.cos(u.v) * u.d)


def cos(u):  # TODO 4
    u = Dual.lift(u)
    raise NotImplementedError("TODO 4: cos")


def exp(u):  # TODO 5
    u = Dual.lift(u)
    raise NotImplementedError("TODO 5: exp")


def log(u):  # TODO 6 (natural logarithm ln)
    u = Dual.lift(u)
    raise NotImplementedError("TODO 6: log")


def sqrt(u):
    """Uses your power rule."""
    return Dual.lift(u) ** 0.5


def tan(u):
    """Uses your quotient rule."""
    return sin(u) / cos(u)


# ---- using the machine ------------------------------------------------------
def derivative(f, x):
    """f'(x): seed the input with dx/dx = 1 and read the derivative part."""
    return Dual.lift(f(Dual(x, 1.0))).d


def value(f, x):
    return Dual.lift(f(Dual(x, 0.0))).v


def central(f, x, h=1e-5):
    """Numerical check from Session 4."""
    return (value(f, x + h) - value(f, x - h)) / (2 * h)


# Each test: name, the TODO it needs, f written with this module, exact f'.
TESTS = [
    ("x * x", 1, lambda x: x * x, lambda x: 2 * x),
    ("x * sin(x)", 1, lambda x: x * sin(x), lambda x: math.sin(x) + x * math.cos(x)),
    ("1 / x", 2, lambda x: 1 / x, lambda x: -1 / x**2),
    ("x / (x*x + 1)", 2, lambda x: x / (x * x + 1), lambda x: (1 - x * x) / (x * x + 1) ** 2),
    ("(x**2 + 1)**3", 3, lambda x: (x**2 + 1) ** 3, lambda x: 6 * x * (x * x + 1) ** 2),
    ("sqrt(x)", 3, lambda x: sqrt(x), lambda x: 0.5 / math.sqrt(x)),
    ("cos(x**2)", 4, lambda x: cos(x**2), lambda x: -2 * x * math.sin(x * x)),
    ("exp(-x**2)", 5, lambda x: exp(-(x**2)), lambda x: -2 * x * math.exp(-x * x)),
    ("1 / (1 + exp(-x))", 5, lambda x: 1 / (1 + exp(-x)),
     lambda x: math.exp(-x) / (1 + math.exp(-x)) ** 2),
    ("log(x**2 + 1)", 6, lambda x: log(x**2 + 1), lambda x: 2 * x / (x * x + 1)),
    ("x**x = exp(x log x)", 6, lambda x: exp(x * log(x)), lambda x: x**x * (math.log(x) + 1)),
]


def run_tests(x=0.7):
    done = 0
    for name, todo, f, fp in TESTS:
        try:
            got = derivative(f, x)
        except (NotImplementedError, TypeError) as err:
            print(f"  ....    {name:22} not done yet: {err}")
            continue
        exact = fp(x)
        ok = abs(got - exact) <= 1e-12 * (1 + abs(exact))
        done += ok
        mark = "PASS" if ok else "FAIL"
        print(f"  {mark}    {name:22} f'({x}) = {got:.12g}   exact {exact:.12g}"
              f"   central difference {central(f, x):.12g}")
    print(f"{done}/{len(TESTS)} tests pass.")


def plot(f, a, b, x0=None, title="f and f'"):
    """Optional (needs matplotlib): f, f' and the tangent line at x0."""
    import matplotlib.pyplot as plt

    n = 400
    xs = [a + (b - a) * i / n for i in range(n + 1)]
    plt.plot(xs, [value(f, x) for x in xs], label="f")
    plt.plot(xs, [derivative(f, x) for x in xs], "--", label="f'")
    if x0 is not None:
        y0, m = value(f, x0), derivative(f, x0)
        plt.plot(xs, [y0 + m * (x - x0) for x in xs], ":", label=f"tangent at {x0}")
        plt.plot([x0], [y0], "o")
    plt.axhline(0, color="grey", lw=0.6)
    plt.legend()
    plt.title(title)
    plt.show()


if __name__ == "__main__":
    run_tests()
    # Homework bonus (Sheet 5): uncomment when all TODOs pass.
    # def g(x):
    #     return sin(x**2) * exp(x) / (1 + x**2)
    # print("g'(0.5) =", derivative(g, 0.5), " central:", central(g, 0.5))
    # plot(g, -2, 2, x0=0.5)
