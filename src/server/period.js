// v10.5 Laporan Periodik: Weekly/Monthly Sales (+ Reason Pencapaian), Weekly Genset, Monthly APAR.
// Data di dco.period_reports (migrasi 20261215_012_v10_5_laporan_periodik.sql).
// Authorization and store isolation enforced by SQL SECURITY DEFINER RPC.
export async function list_(ctx, p = {}) {
  const query={
    p_type:p.type&&p.type!=='SEMUA'?p.type:null,
    p_store:p.toko&&p.toko!=='SEMUA'?p.toko:null,
    p_from:p.from||null,p_to:p.to||null,
    p_limit:Math.min(200,Math.max(1,Number(p.limit)||100)),
    p_offset:Math.max(0,Number(p.offset)||0),
  };
  const status=String(p.status||'').trim(),q=String(p.q||'').trim().toLowerCase();
  if(!status&&!q)return ctx.call('dco_period_list',query);
  // The SQL RPC does not expose a status/search parameter. Filter ALL
  // authorized pages server-side, then paginate; never filter only the
  // first 100 loaded rows (that produced wrong counts and empty results).
  const records=[];let offset=0,total=0,hasMore=true;
  for(let page=0;hasMore&&page<100;page++){
    const result=await ctx.call('dco_period_list',{...query,p_offset:offset,p_limit:200});
    const batch=result.rows||[];
    records.push(...batch);offset+=batch.length;total=Number(result.total)||offset;
    hasMore=!!result.hasMore&&batch.length>0&&offset<total;
    if(records.length>=20000&&hasMore)throw new Error('Pencarian riwayat melebihi 20.000 baris. Sempitkan tanggal atau toko.');
  }
  if(hasMore)throw new Error('Riwayat terlalu besar untuk pencarian lengkap. Sempitkan filter tanggal atau toko.');
  const filtered=records.filter(r=>(!status||r.validation_status===status)&&(!q||
    [r.toko,r.report_type,r.period_key,r.submitted_by,r.validation_note,
     r.payload&&r.payload.reason,r.payload&&r.payload.issues,r.payload&&r.payload.notes]
      .some(v=>String(v||'').toLowerCase().includes(q))));
  return {rows:filtered.slice(query.p_offset,query.p_offset+query.p_limit),total:filtered.length,
    hasMore:query.p_offset+query.p_limit<filtered.length};
}
export async function submit_(ctx, p = {}) {
  return ctx.call('dco_period_submit', {
    p_type: String(p.type || ''),
    p_store: ctx.me.isMgr ? String(p.toko || '') : ctx.me.toko,
    p_report_date: String(p.date || ''),
    p_payload: p.payload || {},
    p_evidence: p.evidence || {},
  });
}
export async function validate_(ctx, p = {}) {
  if (!ctx.me.isMgr) throw new Error('Hanya SPV Area atau Master yang boleh melakukan validasi');
  return ctx.call('dco_period_validate', {
    p_id: p.id,
    p_action: p.action,
    p_note: p.note || '',
  });
}
export async function summary_(ctx, p = {}) {
  return ctx.call('dco_period_summary', { p_date: p.date || null });
}
