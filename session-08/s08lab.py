"""Math105 Calculus 1 - Session 8 lab (starter).

Two short tasks for the (e) "Code" stages of Sheet 8, Part C:

  Question 5(e): find candidate inflection points by scanning where the
                 numerical second derivative changes sign.
  Question 6(e): watch floating-point cancellation in (1 - cos x) / x^2.

Run:  python3 s08lab.py      (or upload to Google Colab: !python s08lab.py)
Fill in the lines marked TODO. Guided path: the TODOs are one or two lines.
Open path: write your own versions (see the sheet) and keep only the tests.
"""
import math


# ---------------------------------------------------------------- Question 5
def f(x):
    return x / (x**2 + 1)


def second_difference(g, x, h=1e-3):
    """Numerical second derivative (Session 6)."""
    return (g(x + h) - 2 * g(x) + g(x - h)) / h**2


def sign_changes(g, a, b, n=997, h=1e-3):
    """Midpoints of grid cells [x_k, x_{k+1}] where the second difference
    of g changes sign. These are only candidates for inflection points."""
    found = []
    step = (b - a) / n
    for k in range(n):
        x0 = a + k * step
        x1 = x0 + step
        d0 = second_difference(g, x0, h)
        d1 = second_difference(g, x1, h)
        # TODO 1: if d0 and d1 have opposite signs (d0 * d1 < 0),
        #         append the midpoint (x0 + x1) / 2 to found.
        ...
    return found


# ---------------------------------------------------------------- Question 6
def ratio(x):
    return (1 - math.cos(x)) / x**2


def table():
    # TODO 2: for k = 1, 2, ..., 9 print x = 10**(-k) and ratio(x).
    #         Predict the values before you run it!
    ...


if __name__ == "__main__":
    print("Q5: candidate inflection points of x/(x^2+1) on [-5, 5]:")
    print(sign_changes(f, -5, 5))
    print("exact: -sqrt(3), 0, sqrt(3) =", -math.sqrt(3), 0, math.sqrt(3))
    print()
    print("Q6: (1 - cos x) / x^2 for small x (exact limit 1/2):")
    table()
