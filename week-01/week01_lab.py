"""Math105 Calculus 1 -- Week 1 mandatory set (Exercise Set W1), part (e).

One section per exercise. Each section has a GUIDED task (fill in the lines
marked TODO) and an OPEN task (write the function yourself; a stub is given).
Do the path you chose in the sheet. Run the file with

    python3 week01_lab.py

and submit this file together with its printed output. Write your
interpretation (one or two sentences per exercise) in your answers, not here.
"""

import math


# ---------------------------------------------------------------- Exercise 1
def first_index_within(a, L, eps, n_max=10**6):
    """Smallest n in 1..n_max with |a(n) - L| < eps, or None."""
    for n in range(1, n_max + 1):
        if False:  # TODO (Guided): replace False by the test |a_n - L| < eps
            return n
    return None


def valid_N(a, L, eps, n_max):
    """(Open) Smallest N such that |a(n) - L| < eps for every N <= n <= n_max."""
    raise NotImplementedError  # TODO (Open)


# ---------------------------------------------------------------- Exercise 2
def table_of_terms(c, n_last, every=10):
    """Print c(n) for n = 1, every, 2*every, ..., n_last."""
    for n in [1] + list(range(every, n_last + 1, every)):
        print(f"  n = {n:4d}   c_n = {c(n):.4f}")


# ---------------------------------------------------------------- Exercise 3
def cancellation_table(k_max=10):
    """Naive and rewritten formula for (1 - cos x)/x^2 at x = 10^-1..10^-k_max."""
    for k in range(1, k_max + 1):
        x = 10.0**-k
        naive = (1 - math.cos(x)) / x**2
        rewritten = 0.0  # TODO (Guided): sin(x)^2 / (x^2 (1 + cos x))
        print(f"  x = 1e-{k:<2d}  naive = {naive:.12f}   rewritten = {rewritten:.12f}")


# ---------------------------------------------------------------- Exercise 4
def T1(n):
    return 500 * n * math.log2(n)


def T2(n):
    return n**2 / 10


def crossover(f, g, n_start=2, n_max=10**7):
    """First n >= n_start with f(n) < g(n), or None."""
    for n in range(n_start, n_max):
        pass  # TODO (Guided): return n as soon as f(n) < g(n)
    return None


# ---------------------------------------------------------------- Exercise 5
def tax_marginal(income):
    """0% up to 15 000, 20% on the part 15 000-35 000, 40% above 35 000."""
    raise NotImplementedError  # TODO (Guided)


def tax_whole(income):
    """No tax up to 15 000; 20% of the whole income up to 35 000; 40% above."""
    raise NotImplementedError  # TODO (Guided)


# ---------------------------------------------------------------- Exercise 6
def bisect(f, a, b, tol):
    """Bisection on [a, b] with f(a), f(b) of opposite signs.
    Returns (approximate root, number of steps)."""
    fa = f(a)
    steps = 0
    while b - a > tol:
        m = (a + b) / 2
        fm = f(m)
        # TODO (Guided): keep the half [a, m] or [m, b] where the sign changes
        # (update a, fa or b), then count the step.
        raise NotImplementedError
    return (a + b) / 2, steps


# ---------------------------------------------------------------- Exercise 7
def difference_errors(f, x0, exact, k_max=16):
    """Forward and central difference errors for h = 10^-1 .. 10^-k_max."""
    for k in range(1, k_max + 1):
        h = 10.0**-k
        forward = (f(x0 + h) - f(x0)) / h
        central = (f(x0 + h) - f(x0 - h)) / (2 * h)
        print(f"  h = 1e-{k:<2d}  forward error = {abs(forward - exact):.2e}"
              f"   central error = {abs(central - exact):.2e}")


# ---------------------------------------------------------------- Exercise 8
def one_sided_quotients(f, a, h):
    """(left, right) difference quotients of f at a with step h > 0."""
    left = 0.0   # TODO (Guided): (f(a - h) - f(a)) / (-h)
    right = 0.0  # TODO (Guided): (f(a + h) - f(a)) / h
    return left, right


def kink_detector(f, a):
    """(Open) Return 'differentiable', 'corner' or 'vertical tangent/other'."""
    raise NotImplementedError  # TODO (Open)


# ---------------------------------------------------------------- Exercise 9
def revenue(p):
    """R(p) = p * q(p) with q(p) = 1000 - 20 p."""
    raise NotImplementedError  # TODO (Guided)


# --------------------------------------------------------------- Exercise 10
class Dual:
    """A pair (v, d): the value of a function and of its derivative."""

    def __init__(self, v, d=0.0):
        self.v, self.d = v, d

    @staticmethod
    def _lift(o):
        return o if isinstance(o, Dual) else Dual(o, 0.0)

    def __add__(self, o):
        o = Dual._lift(o)
        return Dual(self.v + o.v, self.d + o.d)

    __radd__ = __add__

    def __sub__(self, o):
        o = Dual._lift(o)
        return Dual(self.v - o.v, self.d - o.d)

    def __rsub__(self, o):
        return Dual._lift(o) - self

    def __mul__(self, o):
        o = Dual._lift(o)
        return Dual(self.v * o.v, self.d * o.v + self.v * o.d)  # product rule

    __rmul__ = __mul__

    def __truediv__(self, o):
        o = Dual._lift(o)
        return Dual(self.v / o.v, (self.d * o.v - self.v * o.d) / o.v**2)

    def __rtruediv__(self, o):
        return Dual._lift(o) / self

    def __neg__(self):
        return Dual(-self.v, -self.d)

    def __repr__(self):
        return f"Dual(value={self.v:.10g}, derivative={self.d:.10g})"


def sin(u):
    return Dual(math.sin(u.v), math.cos(u.v) * u.d)


def cos(u):
    return Dual(math.cos(u.v), -math.sin(u.v) * u.d)


def exp(u):
    raise NotImplementedError  # TODO (Guided): one line, use the chain rule


def variable(x):
    """The input x as a dual number: (x, 1)."""
    return Dual(x, 1.0)


# ---------------------------------------------------------------- main
if __name__ == "__main__":
    def run(title, task):
        print(f"\n== {title}")
        try:
            task()
        except NotImplementedError:
            print("  (not done yet)")

    def ex1():
        a = lambda n: (3 * n + 1) / (n + 2)
        for eps in (1e-1, 1e-2, 1e-3, 1e-4):
            print(f"  eps = {eps:g}: first n = {first_index_within(a, 3, eps)}")

    def ex2():
        c = lambda n: n / 1.01**n
        print("  up to 50:"); table_of_terms(c, 50)
        print("  up to 300:"); table_of_terms(c, 300, every=50)

    def ex4():
        print(f"  first n with T1 < T2: {crossover(T1, T2)}")

    def ex5():
        for I in (34_000, 35_000, 36_000, 40_000, 50_000):
            print(f"  I = {I}: net marginal = {I - tax_marginal(I):.0f},"
                  f" net whole = {I - tax_whole(I):.0f}")

    def ex6():
        root, steps = bisect(lambda x: math.cos(x) - x, 0.0, 1.0, 1e-12)
        print(f"  root = {root:.15f} after {steps} steps")

    def ex7():
        difference_errors(lambda x: x**3, 1.0, 3.0)

    def ex8():
        for h in (1e-2, 1e-4, 1e-6):
            print(f"  h = {h:g}: |x^2-4| at 2 -> {one_sided_quotients(lambda x: abs(x*x - 4), 2.0, h)},"
                  f"  x|x| at 0 -> {one_sided_quotients(lambda x: x * abs(x), 0.0, h)}")

    def ex9():
        h = 1e-4
        print(f"  central difference R'(30) = {(revenue(30 + h) - revenue(30 - h)) / (2 * h):.4f}")
        best = max((round(0.01 * k, 2) for k in range(0, 5001)), key=revenue)
        print(f"  best price on a 0.01 grid: {best}, revenue {revenue(best):.2f}")

    def ex10():
        t = variable(10.0)
        T = 20 + 70 * exp(-0.1 * t)
        print(f"  T(10), T'(10) = {T}")

    for title, task in [("Exercise 1", ex1), ("Exercise 2", ex2),
                        ("Exercise 3", cancellation_table), ("Exercise 4", ex4),
                        ("Exercise 5", ex5), ("Exercise 6", ex6),
                        ("Exercise 7", ex7), ("Exercise 8", ex8),
                        ("Exercise 9", ex9), ("Exercise 10", ex10)]:
        run(title, task)
