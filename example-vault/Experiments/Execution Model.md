# Execution Model · Who computes element 1025?

A GPGPU gives large amounts of similar work from general-purpose programs to the GPU. In CUDA, for example, the host prepares buffers and submits a kernel; thread blocks in the grid are distributed to streaming multiprocessors, and threads within a block execute as warps of 32 threads. When branches diverge, some lanes may stay idle. This width does not apply directly to every GPU. See the [NVIDIA programming model](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html).

```cuda
__global__ void add(const float* a, const float* b, float* c, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) c[i] = a[i] + b[i];
}
```

For 1,025 elements, launch five blocks of 256 threads. In the last block, only index 1024 is valid; the other 255 threads do not write back. If every thread must pass a block barrier, reconsider early exits; see [[Tiled Matrix Multiplication]].

- [x] 🎯 Draw the grid-to-element index mapping #execution 🛫 2026-12-08 📅 2026-12-12 ✅ 2026-12-11 %%[tid:: bbbbcccc]%% %%[parent:: aaaabbbb]%%
- [x] 🎯 Check the last write for length 1025 #validation 📅 2026-12-12 ✅ 2026-12-12
- [ ] 🎯 #execution Compare contiguous and parity branches 🔽 📅 2026-12-18 ✅ 2026-12-19
- [ ] 🎯 Explain launch overhead for small inputs #teaching ⏳ 2026-12-21