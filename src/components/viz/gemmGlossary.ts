/**
 * Architecture terms used by the GEMM demo. `id` matches the diagram unit that
 * highlights when the entry is hovered (and vice versa).
 */
export const GLOSSARY: {
  id: string;
  term: string;
  aka?: string;
  def: string;
}[] = [
  {
    id: "gemm",
    term: "GEMM",
    aka: "general matrix multiply",
    def: "D = A × B. Here A and B are FP16 and the sums are accumulated in FP32. It is the operation behind every linear layer and attention projection in an LLM.",
  },
  {
    id: "sm",
    term: "SM",
    aka: "streaming multiprocessor",
    def: "One of the independent cores on the GPU (148 on a B200). Each has its own tensor cores, shared memory, tensor memory and registers. The diagram above is one SM.",
  },
  {
    id: "cta",
    term: "CTA",
    aka: "thread block",
    def: "A group of threads launched together on one SM, sharing that SM's shared memory. In this kernel each CTA owns one output tile at a time.",
  },
  {
    id: "warp",
    term: "Warp",
    def: "32 threads that execute the same instruction together, the unit the GPU schedules. With warp specialization, a single warp can own one job, like issuing TMA loads.",
  },
  {
    id: "warpgroup",
    term: "Warpgroup",
    aka: "WG",
    def: "4 consecutive warps, 128 threads. Reading tensor memory takes a whole warpgroup: each of the 128 threads reads one row.",
  },
  {
    id: "cluster",
    term: "Cluster",
    aka: "CTA cluster",
    def: "CTAs on neighboring SMs that can read each other's shared memory and signal each other's barriers. With cta_group=2, one MMA reads B from both CTAs, doubling the output width.",
  },
  {
    id: "gmem",
    term: "Global memory",
    aka: "GMEM / HBM",
    def: "The GPU's main memory, where A, B and D live. It is large but hundreds of cycles away, so every byte brought on-chip needs to be reused as much as possible.",
  },
  {
    id: "smem",
    term: "Shared memory",
    aka: "SMEM",
    def: "Fast on-chip memory inside each SM, shared by the CTA's threads. A and B tiles are staged here, in a swizzled layout, for the tensor core to read.",
  },
  {
    id: "stage",
    term: "Pipeline stage",
    aka: "PIPE_DEPTH",
    def: "One slot in a ring of SMEM buffers. With more stages, TMA can fill later K blocks while the tensor core reads earlier ones, so more load latency is hidden.",
  },
  {
    id: "tma",
    term: "TMA",
    aka: "Tensor Memory Accelerator",
    def: "A hardware copy engine. One thread describes a rectangular tile, and TMA moves it between global and shared memory asynchronously, freeing the other threads.",
  },
  {
    id: "tensor-core",
    term: "Tensor core",
    def: "The matrix-math unit in each SM. It multiplies whole tiles per instruction and does most of a GEMM's work, so the goal of every optimization here is to keep it busy.",
  },
  {
    id: "mma",
    term: "MMA",
    aka: "matrix multiply-accumulate",
    def: "One tensor-core operation, C += A × B on a tile. Accumulate is off for the first K block of a tile and on for the rest.",
  },
  {
    id: "tcgen05",
    term: "tcgen05",
    def: "Blackwell's fifth-generation tensor core instruction family: tcgen05.mma to compute, .commit to signal a barrier when done, .ld to read results, and .alloc/.dealloc for tensor memory.",
  },
  {
    id: "tmem",
    term: "Tensor memory",
    aka: "TMEM",
    def: "New on Blackwell: 128 lanes × 512 columns of 32-bit storage per SM, private to the tensor core. MMAs write their accumulators here instead of to registers.",
  },
  {
    id: "registers",
    term: "Registers",
    aka: "RF",
    def: "Each thread's private, fastest storage. The writeback warpgroup pulls accumulators from TMEM into registers to cast them to FP16.",
  },
  {
    id: "mbarrier",
    term: "mbarrier",
    def: "A hardware barrier in shared memory with an arrival count and a phase bit that flips each round. TMA and tcgen05 can arrive on one automatically when a copy or MMA finishes.",
  },
  {
    id: "warp-spec",
    term: "Warp specialization",
    def: "Giving each warp one job: a TMA producer, MMA consumers and writeback warpgroups. Each runs its own loop, chained by four mbarriers instead of taking turns.",
  },
  {
    id: "epilogue",
    term: "Epilogue",
    aka: "writeback",
    def: "Everything after a tile's K loop: TMEM → registers, cast FP32 → FP16, registers → SMEM, then a TMA store to global memory. Until it reads TMEM, the next tile cannot start.",
  },
  {
    id: "persistent",
    term: "Persistent kernel",
    def: "Launch one CTA per SM and loop over output tiles, instead of one CTA per tile. A tile scheduler orders tiles so neighbors reuse the same A and B rows from L2 cache.",
  },
  {
    id: "tirx",
    term: "TIRX",
    def: "An extension of Apache TVM's tensor IR for writing GPU kernels in Python, with direct access to TMA, tcgen05, TMEM and mbarriers. The kernel was written in it.",
  },
];
