// A standard clinical ECoG grid: 4 x 4 platinum contacts, 10 mm apart, in a silicone sheet.
export const PER_SIDE = 4
const SPACING = 10
export const HALF = 20.5 // half the width of the sheet, in mm
export const REACH = { half: HALF + 0.5, top: 32 } // how much surface the sheet and lead cover

export const CONTACTS = []
for (let row = 0; row < PER_SIDE; row++)
  for (let col = 0; col < PER_SIDE; col++)
    CONTACTS.push([(col - (PER_SIDE - 1) / 2) * SPACING, (row - (PER_SIDE - 1) / 2) * SPACING])
