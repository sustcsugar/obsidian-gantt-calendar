# Boundary Validation

Leaf tasks for [[Tiled Matrix Multiplication]]. Use T=16 with M=17, N=31, and K=19: the output has 2×2 tiles, and the reduction direction has only three valid elements in the second round. Fill everything with ones first; every output should be 19. Then use asymmetric inputs to catch transpose errors.

- [ ] 🎯 Validate tail-tile zero padding #validation [priority:: high] [created:: 2026-12-15] [start:: 2026-12-18] [scheduled:: 2026-12-19] [due:: 2026-12-21] %%[parent:: ccccdddd]%%
- [ ] 🎯 Check the last-row guard #validation 📅 2026-12-20 %%[parent:: ccccdddd]%%
- [x] 🎯 Create an identity-matrix case #validation [due:: 2026-12-16] [completion:: 2026-12-16]
- [ ] 🎯 Save the first mismatching coordinate and raw input so the asymmetric-matrix transpose error at the boundary tile can be reproduced offline #validation #kernel 📅 2026-12-19
- [ ] 🎯 Compare zero and random matrices #validation ⏬ 📅 2026-12-22

Check non-finite values separately during validation. For finite values, record absolute and relative error; when the reference is near zero, use an absolute error threshold. Do not treat one passing size as proof that every size passes.