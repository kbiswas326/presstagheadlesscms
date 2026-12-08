// Site templates a tenant can pick in Admin > Customization > Site Template.
// Keep this list in step with the select in presstag-admin/app/settings/customization.
export const TEMPLATE_IDS = ['classic', 'editorial', 'modern', 'news', 'magazine', 'minimal', 'spotlight'];

const TEMPLATE_ALIASES = {
  bold: 'modern',
};

export const resolveTemplateId = (raw) => {
  const cleaned = String(raw || '').trim().toLowerCase();
  const aliased = TEMPLATE_ALIASES[cleaned] || cleaned;
  return TEMPLATE_IDS.includes(aliased) ? aliased : 'classic';
};
