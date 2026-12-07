"""Math105 Calculus 1 - Session 6 lab (starter).

Two short tasks for the (e) "Code" stages of Sheet 6, Part C:

  Question 9(e):  check an implicit derivative numerically, without ever
                  solving the equation of the curve for y.
  Question 10(e): second derivatives by finite differences, and what
                  floating-point arithmetic does to them.

Run:  python3 s06lab.py      (or upload to Google Colab: !python s06lab.py)
Fill in the lines marked TODO. Guided path: the TODOs are one line each.
Open path: write your own versions (see the sheet) and keep only the tests.
"""
import math


# ---------------------------------------------------------------- Question 9
# The folium of Descartes  x^3 + y^3 = 6xy  passes through (3, 3).
def F(x, y):
    return x**3 + y**3 - 6 * x * y


def y_of(x, lo=2.5, hi=3.5, steps=60):
    """The y in [lo, hi] with F(x, y) = 0, found by bisection (Session 3).

    Near x = 3 the upper branch of the folium has exactly one such y.
    """
    for _ in range(steps):
        mid = (lo + hi) / 2
        # TODO 1: if F(x, lo) and F(x, mid) have opposite signs (or one is 0),
        #         the root is in [lo, mid]: set hi = mid; otherwise set lo = mid.
        ...
    return (lo + hi) / 2


def slope_numeric(x, h=1e-5):
    """Central difference (y(x+h) - y(x-h)) / (2h) of the implicit y(x)."""
    # TODO 2: one line, using y_of.
    ...


def slope_formula(x, y):
    """Your implicit derivative dy/dx of the folium, as a function of x and y."""
    # TODO 3: one line (Question 9(c)).
    ...


# ---------------------------------------------------------------- Question 10
def second_diff(f, x, h):
    """(f(x+h) - 2 f(x) + f(x-h)) / h^2."""
    # TODO 4: one line.
    ...


def second_diff_table(f, x, exact):
    """Print h, the second difference and its error for h = 10^-1 ... 10^-8."""
    print(f"{'h':>8} {'second difference':>20} {'error':>12}")
    for k in range(1, 9):
        h = 10.0 ** (-k)
        approx = second_diff(f, x, h)
        print(f"{h:8.0e} {approx:20.12f} {abs(approx - exact):12.2e}")


# ---------------------------------------------------------------- tests
def main():
    print("Question 9: folium x^3 + y^3 = 6xy near (3, 3)")
    y3 = y_of(3.0)
    test = y_of(2.9)
    if test is None or abs(F(2.9, test)) > 1e-9:
        print("  y_of: not done yet (TODO 1)")
        return
    print(f"  y(3) = {y3:.10f}")
    num = slope_numeric(3.0)
    form = slope_formula(3.0, y3)
    if num is None or form is None:
        print("  slopes: not done yet (TODO 2, TODO 3)")
        return
    print(f"  numeric slope  = {num:.8f}")
    print(f"  formula slope  = {form:.8f}")
    print("  PASS" if abs(num - form) < 1e-6 else "  FAIL: compare your formula with the numbers")

    print("\nQuestion 10: second difference of sin at x = 1 (exact: -sin 1)")
    if second_diff(math.sin, 1.0, 0.1) is None:
        print("  second_diff: not done yet (TODO 4)")
        return
    # PREDICT before running: for which h is the error smallest?
    second_diff_table(math.sin, 1.0, -math.sin(1.0))


if __name__ == "__main__":
    main()
