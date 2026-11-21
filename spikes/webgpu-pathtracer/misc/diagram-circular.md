Circular-map path for the spike's default circular schedule: independent
32-triangle teams, SAH BVH and `loops=original`. The application's overall shadow default
is still Shadow rays.

Measured workload: full tendrils, 455,048 triangles, 512×384, four camera samples,
one shadow pass, 8×8 grid with 52 active cells. Native Windows Chrome 157 / NVIDIA
Pascal, final circular-optimization three-pair benchmark on 2026-11-21. Optimized medians:
5.616 s setup wall, 4.614 s projection GPU, about 5 ms primary capture GPU.
Cached diffuse refinement is measured separately at eight samples and three
surface interactions: 0.596 s trace GPU and about 4.5 ms cache combination GPU.

```mermaid
sequenceDiagram
    participant CPU as CPU scheduler
    participant GPU as GPU compute
    participant CACHE as Hit and direct-light cache
    participant VIEW as GPU presentation

    Note over CPU,VIEW: Circular raster maps, SAH BVH, independent 32-triangle teams, original loops
    opt Geometry changed
        CPU->>CPU: Evaluate geometry and build SAH BVH
        CPU->>GPU: Upload geometry and BVH
    end
    CPU->>CPU: Check map cache identity

    alt Cached maps are valid
        Note over GPU,CACHE: Reuse primary hits, visibility results and direct RGB
    else Maps need rebuilding
        Note over CPU,VIEW: The first mapped preview waits for preparation
        loop Each camera sample
            CPU->>GPU: Capture primary hits once
            GPU->>CACHE: Store position, normals, albedo and triangle ID
            GPU-->>CPU: Capture queue completion

            loop Each shadow pass
                loop Each adaptive batch of 1 to 16 chunks
                    CPU->>GPU: Dispatch chunks of up to 1024 hits
                    Note over GPU: Hit workgroups execute in parallel, 32 lanes per hit
                    rect rgb(255, 235, 220)
                        Note over GPU,CACHE: MAIN MEASURED BOTTLENECK<br/>Whole map kernel totals about 4.61 GPU seconds<br/>Internal costs are not separately timed
                        GPU->>GPU: Construct each hit's light-cone projection frame
                        loop Until disk is fully blocked or candidates are exhausted
                            GPU->>GPU: Lane 0 traverses BVH and gathers up to 32 candidates
                            Note over GPU: Serial gather within each hit team<br/>Conservative node tests can admit irrelevant triangles
                            GPU->>GPU: Up to 32 lanes clip and project candidate triangles
                            GPU->>GPU: Scan-convert polygon row spans into circular bitmasks
                            GPU->>GPU: Barrier, lane 0 unions masks, barrier
                            Note over GPU: Repeated geometry work and team synchronization<br/>Up to 31 extra candidates may be processed before full-mask exit
                        end
                        GPU->>CACHE: Store averaged direct RGB and last-pass mask
                    end
                    GPU-->>CPU: Queue completion and optional timing readback
                    CPU->>CPU: Check cancellation, adapt batch size and yield
                end
            end
        end
        Note over CPU,GPU: SECONDARY SETUP OVERHEAD<br/>297 to 313 projection batches in measured runs<br/>About 1 second wall beyond projection includes capture and scheduling
    end

    loop Each diffuse sample batch
        CPU->>GPU: Dispatch sample and camera paths
        CACHE-->>GPU: Read cached primary hits
        GPU->>GPU: Trace secondary diffuse paths and shadow rays
        Note over GPU: REFINEMENT COST<br/>About 0.60 GPU seconds for 8 samples and 3 interactions
        CACHE-->>GPU: Read cached direct RGB
        GPU->>GPU: Combine cached light, about 4.5 ms GPU across 8 samples
        GPU->>GPU: Accumulate linear RGB
        opt First, scheduled intermediate or final preview
            GPU->>VIEW: Display accumulated image
        end
    end
    Note over GPU,VIEW: Map preparation is not repeated for every diffuse sample
```

The shaded block is one measured GPU stage. Its BVH gather, clipping, projection,
scan conversion and barriers are plausible optimization targets, not separately
ranked bottlenecks. The roughly one-second difference between setup wall time
and projection GPU time includes capture, encoding, queue/timing readbacks and
yields. It is not a measurement of pure CPU work or idle GPU time.

The default 8×8 map uses two u32 mask words and 52 active disk cells. Triangles
are projected and scan-converted in compute, with no ray intersection per map
cell and no graphics atlas pass. Fully covered hits exit early. Geometry and BVH
remain uploaded across camera changes, while camera/settings changes can
invalidate the cached primary hits and direct lighting.

Source references: `../occlusion-maps.ts` (capture, chunking and cache lifecycle),
`../occlusion-map.wgsl` (`nextCandidate` and conservative cone bounds),
`../raster-map.wgsl` (`rasterTeams`, `rasterTriangle`, `storeRaster`),
`../main.ts` (map identity, diffuse dispatch and cache combination).
Timing evidence: `/tmp/modeler-circular-final-native-result.json` (ephemeral),
with the durable benchmark description in `../README.md`.

Geometry compilation and the CPU BVH build are outside map-setup timings. SAH
can add one-time build latency, while the cached scene is retained for later views.
