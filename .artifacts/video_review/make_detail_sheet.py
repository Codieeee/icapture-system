import cv2
import math
import numpy as np
from pathlib import Path

video = Path('.artifacts/video_review/11111111.mp4')
out_dir = Path('.artifacts/video_review/frames')
cap = cv2.VideoCapture(str(video))
fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
targets = [x / 4 for x in range(16, 45)] + [x / 4 for x in range(120, 143)]
target_frames = {round(t * fps): t for t in targets}
tiles = []
index = 0
while True:
    ok, frame = cap.read()
    if not ok:
        break
    if index in target_frames:
        second = target_frames[index]
        crop = frame[110:510, 155:950]
        crop = cv2.resize(crop, (636, 320), interpolation=cv2.INTER_CUBIC)
        cv2.rectangle(crop, (0, 0), (115, 28), (0, 0, 0), -1)
        cv2.putText(crop, f'{second:05.2f}s', (8, 20), cv2.FONT_HERSHEY_SIMPLEX,
                    0.58, (255, 255, 255), 1, cv2.LINE_AA)
        tiles.append(crop)
    index += 1

cols, rows = 3, 3
for page in range(math.ceil(len(tiles) / (cols * rows))):
    batch = tiles[page * cols * rows:(page + 1) * cols * rows]
    sheet = np.full((rows * 320, cols * 636, 3), 255, dtype='uint8')
    for tile_index, tile in enumerate(batch):
        y = (tile_index // cols) * 320
        x = (tile_index % cols) * 636
        sheet[y:y + 320, x:x + 636] = tile
    cv2.imwrite(str(out_dir / f'detail-{page + 1}.jpg'), sheet,
                [cv2.IMWRITE_JPEG_QUALITY, 94])

print(f'tiles={len(tiles)} sheets={math.ceil(len(tiles)/(cols*rows))}')
