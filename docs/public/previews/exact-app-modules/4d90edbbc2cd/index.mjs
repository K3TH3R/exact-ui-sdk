export const implementation = () => ({
  pickFiles: (files) =>
    Array.from(files, (file) => ({
      path: file.name,
      name: file.name,
      type: file.type,
      size: file.size,
    })),
});
