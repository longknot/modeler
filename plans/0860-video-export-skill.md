# SPEC-0860 binary frame delivery

The approved amendment is limited to the local modeler-video skill. All tests
below live in `test/conformance/export/video.test.mjs`.

| Requirement | Task in `scripts/export-video.mjs` under the skill | Test |
| --- | --- | --- |
| EXP-R009 | Keep arguments and defaults | parses clip options |
| EXP-R010 | Run indexed seeks and orbit transforms in the page | streams ordered samples |
| EXP-R011 | Close the receiver and encoder on failures, preserve verification and publication | rejects mismatched streams, releases the receiver on delivery failure |
| EXP-R012 | Send PNG blobs to the private loopback receiver | accepts only ordered binary frames |
| EXP-R013 | Gate the next transfer and capture on encoder input | overlaps one capture, stops on failed acknowledgement |

1. Exercise the page function with a controlled view and delayed responses. Test the receiver with a local client and a blocked or failing writer. Confirm the new tests fail first.
2. Connect the receiver to the existing encoder. Document loopback and bounded buffering.
3. Run tagged tests, the library checks, real browser animation and orbit tests, and an MP4 comparison with the previous CLI. Confirm coverage and independent conformance review before verification.

The primary risks are blocked Windows-to-WSL loopback and early encoder failure.
Both must fail cleanly without leaving an open listener or publishing a partial file.
