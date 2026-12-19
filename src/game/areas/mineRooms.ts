// The mine's room pieces: handcrafted rooms that a floor is put together from (areas/mine.ts), as the design doc
// says. Each is 9 by 9 corner points, one letter a point:
//   #  cave rock          .  stone floor          r  floor where a rock may stand
//   m  floor where a monster may stand          o  floor where the way down opens once every monster is beaten
// The middle point (4, 4) is always floor: the floor plan carves passages three points wide straight through from
// room middle to room middle, and no rock stands in one. Every room has an `o`.
// The shapes are Claude's placeholders.

export const ROOM_SIZE = 9;

/** The room a floor starts in: the ladder back up stands against its north wall at `LADDER`, and no monster starts there. */
export const ENTRY_ROOM: readonly string[] = [
  '#########',
  '##.....##',
  '#.......#',
  '#.......#',
  '#...o...#',
  '#.......#',
  '#.r...r.#',
  '##.....##',
  '#########',
];

/** Where the ladder stands in ENTRY_ROOM: west of the middle three columns, which a passage north would carve. */
export const LADDER = { col: 2, row: 1 };

export const ROOMS: readonly (readonly string[])[] = [
  [ // a round cavern
    '###...###',
    '#r.....r#',
    '#..m....#',
    '.........',
    '....o..m.',
    '.........',
    '#.m.....#',
    '#r..r..r#',
    '###...###',
  ],
  [ // a hall with pillars of rock
    '#r.....r#',
    '#.......#',
    '..##.##..',
    '..#m.m#..',
    '....o....',
    '..#...#..',
    '..##.##..',
    '#r..m..r#',
    '#r.....r#',
  ],
  [ // a crooked gallery, rich in rock
    '##r...r##',
    '#r.....rr',
    '#..m.....',
    '.........',
    '...o.m...',
    '.r.....r.',
    'rr..m...#',
    '#r.....r#',
    '##.....##',
  ],
  [ // a narrow den
    '####.####',
    '##r...r##',
    '#.......#',
    '#.m...m.#',
    '....o....',
    '#.......#',
    '#r..m..r#',
    '##r...r##',
    '####.####',
  ],
  [ // a cave with a rock shelf on its east side
    '#.......#',
    '#.r..m..#',
    '#.....###',
    '..m...#r#',
    '....o....',
    '......#r#',
    '#.r...###',
    '#..m..rr#',
    '#.......#',
  ],
  [ // a wide open chamber
    'r.......r',
    '.m.....m.',
    '...r.r...',
    '.........',
    '.r..o..r.',
    '.........',
    '...r.r...',
    '.m.....m.',
    'r.......r',
  ],
];
