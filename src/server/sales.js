// v10.9 Sales & KPI. Batas per toko dan hak isi diperiksa di database (migrasi 20261229_015_v10_9_sales_kpi.sql).
export const load_ = (ctx, p) => ctx.call('dco_skpi_load', { p_bulan: p.bulan || null });
export const save_ = (ctx, p) => ctx.call('dco_skpi_save', { p_ops: p.ops || [], p_perangkat: p.perangkat || '' });
export const def_ = (ctx, p) => ctx.call('dco_skpi_def', { p: p.data || {} });
