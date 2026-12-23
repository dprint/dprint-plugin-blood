#include <stddef.h>
#include <stdint.h>

#ifdef __wasm__
extern void __wasm_call_ctors(void) __attribute__((weak));
static uint8_t g_ctors_called = 0;
#endif

static uint64_t g_state_handle = 0;

uint64_t dprint_blood_get_handle(void) {
#ifdef __wasm__
    if (!g_ctors_called) {
        g_ctors_called = 1;
        if (__wasm_call_ctors) {
            __wasm_call_ctors();
        }
    }
#endif
    return g_state_handle;
}

void dprint_blood_set_handle(uint64_t handle) {
    g_state_handle = handle;
}

uint32_t dprint_blood_slice_ptr(const uint8_t *ptr, size_t len) {
    (void)len;
    return (uint32_t)(uintptr_t)ptr;
}
