import cv2
import math
from pathlib import Path

video = Path('.artifacts/video_review/11111111.mp4')
out_dir = Path('.artifacts/video_review/frames')
out_dir.mkdir(parents=True, exist_ok=True)

cap = cv2.VideoCapture(str(video))
fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
duration = frame_count / fps
times = [i * 1.0 for i in range(int(math.floor(duration)) + 1)]

thumb_w, thumb_h = 384, 216
tiles = []
for second in times:
    cap.set(cv2.CAP_PROP_POS_MSEC, second * 1000)
    ok, frame = cap.read()
    if not ok:
        continue
    frame = cv2.resize(frame, (thumb_w, thumb_h), interpolation=cv2.INTER_AREA)
    cv2.rectangle(frame, (0, 0), (115, 28), (0, 0, 0), -1)
    cv2.putText(frame, f'{second:05.1f}s', (8, 20), cv2.FONT_HERSHEY_SIMPLEX,
                0.58, (255, 255, 255), 1, cv2.LINE_AA)
    tiles.append(frame)

cols, rows = 4, 4
for page in range(math.ceil(len(tiles) / (cols * rows))):
    batch = tiles[page * cols * rows:(page + 1) * cols * rows]
    sheet = 255 * __import__('numpy').ones((rows * thumb_h, cols * thumb_w, 3), dtype='uint8')
    for index, tile in enumerate(batch):
        y = (index // cols) * thumb_h
        x = (index % cols) * thumb_w
        sheet[y:y + thumb_h, x:x + thumb_w] = tile
    cv2.imwrite(str(out_dir / f'contact-{page + 1}.jpg'), sheet,
                [cv2.IMWRITE_JPEG_QUALITY, 92])

print(f'duration={duration:.2f}s samples={len(tiles)} sheets={math.ceil(len(tiles)/(cols*rows))}')

# Detailed crops of the Eastbound Main feed during both rider passages.
detail_times = [x / 4 for x in range(16, 45)] + [x / 4 for x in range(120, 143)]
detail_tiles = []
for second in detail_times:
    cap.set(cv2.CAP_PROP_POS_MSEC, second * 1000)
    ok, frame = cap.read()
    if not ok:
        continue
    crop = frame[110:510, 155:950]
    crop = cv2.resize(crop, (636, 320), interpolation=cv2.INTER_CUBIC)
    cv2.rectangle(crop, (0, 0), (115, 28), (0, 0, 0), -1)
    cv2.putText(crop, f'{second:05.2f}s', (8, 20), cv2.FONT_HERSHEY_SIMPLEX,
                0.58, (255, 255, 255), 1, cv2.LINE_AA)
    detail_tiles.append(crop)

cols, rows = 3, 3
for page in range(math.ceil(len(detail_tiles) / (cols * rows))):
    batch = detail_tiles[page * cols * rows:(page + 1) * cols * rows]
    sheet = 255 * __import__('numpy').ones((rows * 320, cols * 636, 3), dtype='uint8')
    for index, tile in enumerate(batch):
        y = (index // cols) * 320
        x = (index % cols) * 636
        sheet[y:y + 320, x:x + 636] = tile
    cv2.imwrite(str(out_dir / f'detail-{page + 1}.jpg'), sheet,
                [cv2.IMWRITE_JPEG_QUALITY, 94])
