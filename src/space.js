export function fitting(files, most) {
  const fits = new Set(files.filter((file) => file.free && !file.waits));
  let room = most;
  for (const file of files.filter((one) => !one.free && !one.waits).sort((a, b) => b.at - a.at)) if (file.size <= room) { room -= file.size; fits.add(file); }
  return fits;
}
