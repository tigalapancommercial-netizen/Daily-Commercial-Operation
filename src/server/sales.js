// v10.10 Sales Store. Batas per toko dan hak isi diperiksa di database (migrasi 20261229_015 s.d. 017).
export const load_ = (ctx, p) => ctx.call('dco_skpi_load', { p_bulan: p.bulan || null });
export const save_ = (ctx, p) => ctx.call('dco_skpi_save', { p_ops: p.ops || [], p_perangkat: p.perangkat || '' });
export const def_ = (ctx, p) => ctx.call('dco_skpi_def', { p: p.data || {} });
export const atur_ = async (ctx, p) => { const r = await ctx.call('dco_skpi_atur', { p: p.data || {} }); ctx.invalidate('TOKO'); ctx.invalidate('USERS'); return r; };
