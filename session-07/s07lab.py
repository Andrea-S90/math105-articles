"""Math105 Calculus 1 - Session 7 lab (starter).

Two short tasks for the (e) "Code" stages of Sheet 7, Part C:

  Question 7(e): the only root of x^5 + x - 1 = 0, by bisection
                 (IVT: at least one root; Rolle: at most one).
  Question 8(e): grid search for the best window, compared with the exact
                 answer from the closed interval method.

Run:  python3 s07lab.py      (or upload to Google Colab: !python s07lab.py)
Fill in the lines marked TODO. Guided path: the TODOs are one or two lines.
Open path: write your own versions (see the sheet) and keep only the tests.
"""
import math


# ---------------------------------------------------------------- Question 7
def f(x):
    return x**5 + x - 1


def bisect(g, lo, hi, tol=1e-6):
    """A root of g in [lo, hi], assuming g(lo) and g(hi) have opposite signs.

    Returns (root, number of halvings).
    """
    steps = 0
    for _ in range(200):  # safety cap, so an unfinished TODO cannot loop forever
        if hi - lo <= tol:
            break
        mid = (lo + hi) / 2
        # TODO 1: keep the half where g changes sign:
        #         if g(lo) and g(mid) have opposite signs (or g(mid) == 0), set hi = mid;
        #         otherwise set lo = mid.
        ...
        steps += 1
    return (lo + hi) / 2, steps


# ---------------------------------------------------------------- Question 8
def window_area(r):
    """Area of the window of Question 8(c): perimeter 8 m, semicircle radius r."""
    return 8 * r - (2 + math.pi / 2) * r**2


R_MAX = 8 / (2 + math.pi)  # h >= 0 needs r <= R_MAX


def grid_search(F, a, b, n):
    """The grid point a + k (b - a)/n, k = 0..n, where F is largest."""
    best_x, best_v = a, F(a)
    for k in range(n + 1):
        x = a + k * (b - a) / n
        # TODO 2: if F(x) is larger than best_v, remember x and F(x).
        ...
    return best_x


# ---------------------------------------------------------------- tests
def main():
    print("Question 7: x^5 + x - 1 = 0 on [0, 1]")
    # PREDICT before running: how many halvings for tol = 1e-6?
    root, steps = bisect(f, 0.0, 1.0)
    if abs(f(root)) > 1e-5:
        print("  bisect: not done yet (TODO 1)")
    else:
        print(f"  root = {root:.6f} after {steps} halvings,  f(root) = {f(root):.1e}")
        print("  Why is it the only real root? Look at f'(x) = 5x^4 + 1.")

    print("\nQuestion 8: best window, r in [0, %.4f]" % R_MAX)
    exact = 8 / (4 + math.pi)
    print(f"  exact r = 8/(4 + pi) = {exact:.6f},  A = {window_area(exact):.6f}")
    if grid_search(window_area, 0.0, R_MAX, 10) == 0.0:
        print("  grid_search: not done yet (TODO 2)")
        return
    for n in (10, 100, 1000):
        r = grid_search(window_area, 0.0, R_MAX, n)
        print(f"  n = {n:5d}:  r = {r:.6f},  error = {abs(r - exact):.1e}")


if __name__ == "__main__":
    main()
