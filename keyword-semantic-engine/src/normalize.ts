export const fold = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(/(\d)[\s​]+(?=\d)/g, '$1·').replace(/[\s​]+/g, '');
