---
tags: [GPGPU, experiments]
---
# Your First Kernel

## Distribute 1025 outputs across 5 blocks
First read [[Execution Model]]. The following is a standalone teaching program requiring an NVIDIA GPU with CUDA support, a compatible driver, and nvcc. Save the code block as `add.cu`, run `nvcc -O2 -lineinfo add.cu -o add`, then `./add`. Without that environment use [[Experiments Without a GPU]]. This vault has not executed this program on a GPU; the expected output is a validation target.

```cuda
#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>
#include <vector>
void check(cudaError_t e) {
    if (e != cudaSuccess) {
        std::fprintf(stderr, "%s\n", cudaGetErrorString(e));
        std::exit(2);
    }
}
__global__ void add(const float* x, const float* y, float* z, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) z[i] = x[i] + y[i];
}
int main() {
    const int n = 1025, t = 256;
    const size_t bytes = n * sizeof(float);
    std::vector<float> x(n), y(n, 2), z(n);
    for (int i=0; i<n; ++i) x[i] = float(i);
    float *a, *b, *c;
    check(cudaMalloc(&a, bytes));
    check(cudaMalloc(&b, bytes));
    check(cudaMalloc(&c, bytes));
    check(cudaMemcpy(a, x.data(), bytes, cudaMemcpyHostToDevice));
    check(cudaMemcpy(b, y.data(), bytes, cudaMemcpyHostToDevice));
    check(cudaMemset(c, 0, bytes));
    add<<<(n+t-1)/t, t>>>(a,b,c,n);
    check(cudaGetLastError());
    check(cudaDeviceSynchronize());
    check(cudaMemcpy(z.data(), c, bytes, cudaMemcpyDeviceToHost));
    check(cudaFree(c)); check(cudaFree(b)); check(cudaFree(a));
    for (int i=0; i<n; ++i)
        if (z[i] != x[i]+y[i]) {
            std::fprintf(stderr, "mismatch %d\n", i);
            return 1;
        }
    std::printf("PASS %d %.0f\n", n, z.back());
}
```

**Reading the result.** The expected output is `PASS 1025 1026`. These small integers are exactly representable in FP32. Launch errors and execution errors are checked separately because computation may not have finished when the host call returns. Replacing the ceiling division with integer `n/t` leaves the last element at its initial 0 and should report `mismatch 1024`. Restore the formula and also test n=1, 255, 256, 257. Production code must additionally handle n=0 and large-index overflow on the host.

Compare the five stages against the [NVIDIA vectorAdd sample](https://github.com/NVIDIA/cuda-samples/blob/master/cpp/0_Introduction/vectorAdd/README.md). To measure bandwidth, increase n far beyond cache, move timing into device events inside a loop, and confirm the memory budget first.

- [ ] 🎯 Deliberately omit the last element and record the first wrong position #validation 🛫 2026-12-20 📅 2026-12-22 %%[parent:: aa110002]%%

---
[[00 Start Here|Home]] · [[Experiments Without a GPU]] · [[Toolchain and Troubleshooting]] · [[Measurement Protocol]]
