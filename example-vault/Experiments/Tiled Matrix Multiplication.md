# Tiled Matrix Multiplication · Reuse one load

Let A be M×K and B be K×N. One thread computes one element of C; a direct implementation loops K times. Neighboring outputs repeatedly read the same rows or columns. Make the thread block T×T, cooperatively load two tiles per round, and reuse them. See the [CUDA best-practices matrix-multiplication example](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html#shared-memory-in-matrix-multiplication-c-ab).

```text
r = blockY*T + ty, c = blockX*T + tx
acc = 0
for k0 in 0, T, ... < K:
    As[ty,tx] = A[r,k0+tx] if r<M and k0+tx<K else 0
    Bs[ty,tx] = B[k0+ty,c] if k0+ty<K and c<N else 0
    block_barrier()
    for j in 0..T-1: acc += As[ty,j]*Bs[j,tx]
    block_barrier()
if r<M and c<N: C[r,c] = acc
```

The first barrier ensures this round's loads are complete; the second prevents the next round from overwriting shared data before it has been read. At T=16, two FP32 tiles occupy 2×16×16×4 = 2048 bytes. Larger tiles change resource usage, so measure the gain.

- [/] 🎯 Implement shared-memory tiling #kernel ⏫ 🛫 2026-12-14 📅 2026-12-24 %%[tid:: ccccdddd]%% %%[parent:: aaaabbbb]%%
- [x] 🎯 Write a naive multiplication reference #kernel 📅 2026-12-15 ✅ 2026-12-14
- [x] 🎯 #kernel #validation Review the second barrier 🔺 ⏳ 2026-12-19 📅 2026-12-20 ✅ 2026-12-19
- [ ] 🎯 Compare tile widths 16 and 32 #performance 🛫 2026-12-21 📅 2026-12-23

Next stop: [[Boundary Validation]], then [[Memory Budget]].

## Advanced · Turn the pseudocode into a device function

The following CUDA kernel snippet still needs host allocation, launch, validation, and error handling. Matrices are contiguous in row-major order, do not alias, have positive dimensions, and their index products fit in the integer range. Use block=(16,16), grid=(ceil(N/16), ceil(M/16)), and call tiled<16>. Compare the principles with [[Synchronization and Correctness]] and [[Library Baselines and Layouts]].

```cuda
template<int T>
__global__ void tiled(const float* A, const float* B, float* C,
                      int M, int N, int K) {
    __shared__ float sa[T][T], sb[T][T];
    int x=threadIdx.x, y=threadIdx.y;
    int r=blockIdx.y*T+y, c=blockIdx.x*T+x;
    float acc=0;
    for (int p=0; p<K; p+=T) {
        sa[y][x] = (r<M && p+x<K) ? A[r*K+p+x] : 0.f;
        sb[y][x] = (p+y<K && c<N) ? B[(p+y)*N+c] : 0.f;
        __syncthreads();
        for (int j=0; j<T; ++j) acc += sa[y][j]*sb[j][x];
        __syncthreads();
    }
    if (r<M && c<N) C[r*N+c]=acc;
}
```

Try M=17, K=19, and N=31. The lower-right tile has only one valid row and fifteen valid columns. All 256 threads still cooperate to load it. The second K segment has only three valid positions; all others multiply by zero. If the condition for sa also requires c<N, some shapes will incorrectly discard needed A values. Generate a reference with [[Experiments Without a GPU]] first, then use all-ones and asymmetric matrices to isolate errors separately.

**The cost of further optimization**: keeping a 2×2 output per thread lets registers reuse row and column elements, but increases the number of accumulators. Double buffering needs another staging set and may reduce resident blocks. Record registers, shared memory, actual traffic, and kernel time for both versions. The code and performance assumptions above have not yet been compiled or run on a GPU.