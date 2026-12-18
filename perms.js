// CARRY permissions in the app: mirrors the database's has_perm() so buttons and screens match what the server allows.
// The database is the real guard; this only decides what to show.
window.CarryPerms = (() => {
  let role = null, readOnly = false, mine = {}, resources = [], templates = [];
  const ACTIONS = ['view', 'add', 'edit', 'delete'];

  async function load(sb, userId) {
    const [r, p, res, tp] = await Promise.all([
      sb.from('user_roles').select('role,read_only').eq('user_id', userId).maybeSingle(),
      sb.from('user_permissions').select('resource,can_view,can_add,can_edit,can_delete').eq('user_id', userId),
      sb.from('permission_resources').select('resource,label,actions,display_order').order('display_order'),
      sb.from('permission_templates').select('role,resource,can_view,can_add,can_edit,can_delete')
    ]);
    const err = [r, p, res, tp].find(x => x.error);
    if (err) throw err.error;
    role = r.data ? r.data.role : null;
    readOnly = !!(r.data && r.data.read_only);
    mine = {};
    (p.data || []).forEach(x => { mine[x.resource] = x; });
    resources = res.data || [];
    templates = tp.data || [];
    return role;
  }

  // same rule as public.has_perm: owner always; no role never; read-only only views; else the user's box
  function can(resource, action = 'view') {
    if (role === 'owner') return true;
    if (!role) return false;
    if (readOnly && action !== 'view') return false;
    const x = mine[resource];
    return !!(x && x['can_' + action]);
  }

  return {
    ACTIONS, load, can,
    role: () => role,
    isOwner: () => role === 'owner',
    readOnly: () => readOnly,
    hasAny: () => role === 'owner' || Object.values(mine).some(x => x.can_view),
    resources: () => resources,
    templates: () => templates
  };
})();
