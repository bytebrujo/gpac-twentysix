/*
 * WASM stub implementations for symbols that are either:
 * - Defined in applications/ (which we stripped)
 * - Conditionally compiled out but still referenced
 */

#include <gpac/setup.h>
#include <gpac/tools.h>

/* Stub for gpac_force_step_mode - defined in applications/gpac/gpac.c */
void gpac_force_step_mode(Bool for_display)
{
    /* No-op for WASM build - this is used for interactive terminal mode */
    (void)for_display;
}

/* Stub for filter_parse_logs - guarded by GPAC_DISABLE_LOG but still called */
#ifdef GPAC_DISABLE_LOG
struct _gf_filter;
void filter_parse_logs(struct _gf_filter *filter, const char *_logs)
{
    /* No-op when logging is disabled */
    (void)filter;
    (void)_logs;
}
#endif
