// 시험용 KV: Cloudflare KV에서 worker.js가 쓰는 부분(put · getWithMetadata · list · delete, 지워지는 때)을 흉내 냅니다.
export function makeKV(seite = 1000) {
  const m = new Map(), da = k => { const e = m.get(k); if (e && e.expiration * 1000 <= Date.now()) { m.delete(k); return null; } return e || null; };
  return {
    _m: m,
    async put(k, v, { expiration, metadata } = {}) {
      if (JSON.stringify(metadata || null).length > 1024) throw new Error('metadata too large');
      if (!(expiration > Date.now() / 1000 + 60)) throw new Error('expiration');
      m.set(k, { v: v.slice(0), expiration, metadata: structuredClone(metadata) });
    },
    async getWithMetadata(k, typ) { const e = da(k); if (typ !== 'arrayBuffer') throw new Error('type'); return e ? { value: e.v.slice(0), metadata: structuredClone(e.metadata) } : { value: null, metadata: null }; },
    async list({ prefix = '', cursor, limit = seite } = {}) {
      const all = [...m.keys()].filter(k => k.startsWith(prefix) && da(k)).sort(), von = cursor ? Number(cursor) : 0, teil = all.slice(von, von + limit), fertig = von + limit >= all.length;
      return { keys: teil.map(k => ({ name: k, expiration: m.get(k).expiration, metadata: structuredClone(m.get(k).metadata) })), list_complete: fertig, ...(fertig ? {} : { cursor: String(von + limit) }) };
    },
    async delete(k) { m.delete(k); }
  };
}
