// The first screen shows one place at a time. This taps a place at the top if it isn't the one showing. place: its id, or its name.
exports.toPlace = async (page, place) => {
  const b = page.locator('.places [aria-pressed]').and(page.locator(`#at-${place.replace(/\W+/g, '_')}, :text-is("${place}")`)).first(); await b.waitFor();
  if (await b.getAttribute('aria-pressed') !== 'true') await b.tap();
};
