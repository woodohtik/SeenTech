/** Permission `categoryKey` -> the stable slug used by the settings_page.* translation keys. */
const getCategoryKey = (cat: string): string => {
  // `cat` is a permission `categoryKey` (e.g. 'settings_page.staff.permissions.categories.orders');
  // the trailing segment is the stable slug. This previously mapped Arabic labels,
  // which silently broke as soon as the UI language was not Arabic.
  return cat.split('.').pop() || cat;
};

export { getCategoryKey };
