---
tags: [GPGPU, experiment]
---
# Experiments Without a GPU

> [!tip] You only need Python 3
> Save this as tiles.py and run `python3 tiles.py`. It simulates tile indices and boundaries, not parallel timing, real caches, or floating-point throughput. Use the result only to judge correctness.

## First compute one cell
A has 3 rows and 5 columns, and B has 5 rows and 4 columns. Cell i,j of C is the dot product of row i of A and column j of B. With T=2 and K=5, K must be split into three segments of 2, 2, and 1. In the last segment, the second multiplier corresponds to the location that needs zero-padding. There are 12 output cells and 60 multiplications.

```python
def compare(m,k,n,t):
    a = [[(i+p)%7-3 for p in range(k)] for i in range(m)]
    b = [[(2*p-j)%5-2 for j in range(n)] for p in range(k)]
    ref = [[sum(x*y for x,y in zip(row,col)) for col in zip(*b)] for row in a]
    got = [[0]*n for _ in range(m)]
    for i0 in range(0,m,t):
        for j0 in range(0,n,t):
            for p0 in range(0,k,t):
                for i in range(i0,min(m,i0+t)):
                    for j in range(j0,min(n,j0+t)):
                        for p in range(p0,min(k,p0+t)):
                            got[i][j] += a[i][p]*b[p][j]
    for i in range(m):
        for j in range(n):
            assert got[i][j]==ref[i][j], (i,j,got[i][j],ref[i][j])
    print((m,k,n,t), sum(map(sum,got)))
for case in [(3,5,4,2),(1,1,1,8),(17,31,33,16),(16,16,16,16)]:
    compare(*case)
```

Every element matched the Python 3 reference in this vault. The four checksums are **−15, 6, −7, and 1** in order. A checksum can quickly identify an output, but it does not replace element-by-element comparison.

## Breaking it is more important than copying it
Replace `range(0,k,t)` with `range(0,k-k%t,t)`. Predict which cases will drop the tail segment before looking at the assertions. If the final segment happens to be all zeros, skipping it still passes, so try several inputs. The CPU implementation above truncates invalid loop indices; a shared-memory kernel usually requires all collaborators to reach the barrier, so it cannot copy that skip logic directly.

> [!question]- What can you claim after it passes?
> These four integer inputs match an independent dot product element by element. This does not yet prove all dimensions, floating-point rounding, races on a GPU, or performance. Record the conclusion exactly in [[Experiment Log Template]].

- [ ] 🎯 Run all four matrices and keep a failing sample #beginner 🛫 2026-12-18 📅 2026-12-20 %%[parent:: aa110001]%%

---
[[00 Start Here|Home]] · [[Your First Kernel]] · [[Tiled Matrix Multiplication]] · [[Numerical Precision]]