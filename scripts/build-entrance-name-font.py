"""Build the entrance-name WOFF2 subset from an official Source Han Serif SC Heavy OTF.

Requires fonttools[woff]. Usage: python scripts/build-entrance-name-font.py /path/to/font.otf | --check
The full upstream font is a build input only, not a runtime asset.
"""
import re
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
profiles = (root / 'client/src/lib/cardEntranceProfiles.ts').read_text()
characters = ''.join(re.findall(r"name: '([^']+)'", profiles)) + ' '
output = root / 'client/src/components/game/card-entrance/fonts/entrance-names-heavy.woff2'
if len(sys.argv) != 2:
    sys.exit(f'Usage: python {Path(__file__).name} /path/to/font.otf | --check')
check = sys.argv[1] == '--check'
font = TTFont(output if check else sys.argv[1])
missing = set(characters) - set(map(chr, font.getBestCmap()))
if missing:
    sys.exit(f'Missing entrance characters: {"".join(sorted(missing))}')
if check:
    print(f'All {len(set(characters))} entrance characters covered by {output.name}')
    sys.exit(0)
options = subset.Options()
options.name_IDs = ['*']
builder = subset.Subsetter(options=options)
builder.populate(text=characters)
builder.subset(font)
# Rename the modified subset; keep upstream copyright and license metadata.
names = {1: 'Loveca Entrance', 4: 'Loveca Entrance Heavy',
         6: 'LovecaEntrance-Heavy', 16: 'Loveca Entrance', 17: 'Heavy',
         3: 'LovecaEntrance-Heavy-Subset-1'}
for record in font['name'].names:
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
if 'CFF ' in font:
    cff = font['CFF '].cff
    cff.fontNames = ['LovecaEntrance-Heavy']
    cff.topDictIndex[0].FullName = 'Loveca Entrance Heavy'
    cff.topDictIndex[0].FamilyName = 'Loveca Entrance'
font.flavor = 'woff2'
font.save(output)
print(f'{len(set(characters))} characters, {output.stat().st_size} bytes: {output}')
