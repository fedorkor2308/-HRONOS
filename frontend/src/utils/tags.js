const PRESET_TAGS = ['work', 'home', 'study', 'personal', 'health'];


function normalizeTag(value) {
  return String(value || '').trim().replace(/^#+/, '').trim().toLowerCase();
}


function mergeTags(userTags = []) {
  return [...new Set([...PRESET_TAGS, ...userTags.filter(Boolean)])];
}


export { PRESET_TAGS, normalizeTag, mergeTags };
