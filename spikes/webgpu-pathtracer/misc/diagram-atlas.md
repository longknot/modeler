```mermaid
sequenceDiagram
    participant CPU as CPU scheduler
    participant CS as GPU compute
    participant GFX as GPU graphics
    participant AT as Atlas texture
    participant CACHE as Direct-light cache

    CPU->>CS: Upload geometry and BVH once
    Note over AT: Clear once per chunk,<br/>retain coverage between windows

    loop Each camera sample
        CPU->>CS: Capture primary surface hits

        loop Each shadow pass and chunk of ≤4096 hits
            loop Until all maps in chunk finish
                CPU->>CS: Submit batch of 1–16 windows

                loop Each window
                    CS->>CS: Resume BVH traversal and gather candidates

                    alt Hardware clip planes
                        CS->>CS: Pack triangle ID + hit ID pairs
                        Note over CS: BOTTLENECK 1<br/>Traversal + packing: ~6.7 GPU seconds, 347 million candidates
                        CS->>GFX: Draw pairs using original geometry
                        GFX->>GFX: Fetch vertices, project,<br/>hardware clip and rasterize
                        Note over GFX: ~2.7–2.8 GPU seconds
                    else Compute polygon fans — default
                        CS->>CS: Clip polygons and expand triangle fans
                        Note over CS: DOMINANT FAN COST<br/>Traversal + expansion: ~13.8 GPU seconds, 84 MiB intermediate buffer
                        CS->>GFX: Draw expanded vertices
                        GFX->>GFX: Rasterize fans
                        Note over GFX: ~0.7 GPU seconds
                    end

                    GFX->>AT: Mark covered cells
                    CS->>AT: Read cell coverage
                    AT-->>CS: Coverage mask
                    CS->>CS: Reduce mask, retain unfinished cursors
                    Note over CS: Reduction: ~0.85 GPU seconds for hardware clipping
                    CS->>CACHE: Store RGB when map completes
                    CS->>CS: Snapshot window status
                end

                CS-->>CPU: Read back batch status and timings
                Note over CPU,CS: BOTTLENECK 2<br/>About 2425 submission/readback rounds
                CPU->>CPU: Check completion/cancellation, yield
            end
        end
    end

    Note over CS,CACHE: Diffuse refinement reuses cached direct light, no atlas regeneration per path sample
```
