const generateSKU = (name?: string) => {
  const random = Math.floor(10000000 + Math.random() * 90000000);
  return random.toString();
};

export { generateSKU };
