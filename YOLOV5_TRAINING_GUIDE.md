# YOLOv5 Helmet Detection Model Training Guide

## Overview
This guide will help you train a custom YOLOv5 model to detect:
- ✅ **with_helmet** - Riders wearing proper helmets
- ✅ **no_helmet** - Riders without helmets
- ✅ **nutshell_helmet** - Riders with substandard/half helmets

---

## Step 1: Collect Images (50-200 images per class)

### What You Need
| Class | Example Images Needed |
|-------|----------------------|
| with_helmet | 50-200 photos of riders with full helmets |
| no_helmet | 50-200 photos of riders without helmets |
| nutshell_helmet | 50-200 photos of riders with half/substandard helmets |

### Tips for Good Training Data
- Take photos from different angles
- Include different lighting conditions (day, night, shade)
- Include different motorcycle types
- Use real photos from your area if possible

### Sources for Images
1. **Take your own photos** (best for accuracy)
2. **Google Images** (search "motorcycle rider no helmet philippines")
3. **YouTube screenshots** (from traffic videos)

---

## Step 2: Label Your Images (Use Roboflow - FREE)

### 2.1 Create Roboflow Account
1. Go to https://roboflow.com
2. Sign up (free tier is enough)
3. Create a new project:
   - Project name: `helmet-detection`
   - Project type: **Object Detection**

### 2.2 Upload Images
1. Click "Upload" → Select all your images
2. Wait for upload to complete

### 2.3 Annotate Images
For each image:
1. Click the image
2. Draw a bounding box around each rider's head/helmet
3. Select the class:
   - `with_helmet` (proper helmet)
   - `no_helmet` (no helmet)
   - `nutshell_helmet` (half/substandard helmet)
4. Click "Save" → Next image

> 💡 **Tip**: Label the HEAD area, not the whole person

### 2.4 Generate Dataset
1. Click "Generate" → "Create New Version"
2. Preprocessing: Resize to **640x640**
3. Augmentation: Enable "Flip Horizontal" (adds variety)
4. Click "Generate"

### 2.5 Export for YOLOv5
1. Click "Export"
2. Format: **YOLOv5 PyTorch**
3. Click "Show Download Code"
4. Copy the download code (you'll need this)

---

## Step 3: Train on Google Colab (FREE GPU)

### 3.1 Open Training Notebook
1. Go to: https://colab.research.google.com
2. Click: File → New Notebook

### 3.2 Copy This Training Code

**Cell 1: Setup YOLOv5**
```python
!git clone https://github.com/ultralytics/yolov5
%cd yolov5
!pip install -r requirements.txt
```

**Cell 2: Download Your Dataset from Roboflow**
```python
# Replace with YOUR download code from Roboflow
!pip install roboflow

from roboflow import Roboflow
rf = Roboflow(api_key="YOUR_API_KEY")  # ← Get this from Roboflow
project = rf.workspace("YOUR_WORKSPACE").project("helmet-detection")
dataset = project.version(1).download("yolov5")
```

**Cell 3: Create Dataset Config**
```python
import yaml

data_config = {
    'train': '/content/yolov5/helmet-detection-1/train/images',
    'val': '/content/yolov5/helmet-detection-1/valid/images',
    'nc': 3,  # number of classes
    'names': ['with_helmet', 'no_helmet', 'nutshell_helmet']
}

with open('/content/yolov5/helmet_data.yaml', 'w') as f:
    yaml.dump(data_config, f)
```

**Cell 4: Train the Model**
```python
!python train.py --img 640 --batch 16 --epochs 100 --data helmet_data.yaml --weights yolov5s.pt --name helmet_model
```

> ⏰ Training takes 30-60 minutes with free GPU

**Cell 5: Download Your Trained Model**
```python
from google.colab import files
files.download('/content/yolov5/runs/train/helmet_model/weights/best.pt')
```

---

## Step 4: Add Model to Your System

### 4.1 Create Models Folder
```powershell
mkdir C:\Users\ASUS\IcaptureSystemV2\backend\models\yolov5
```

### 4.2 Copy the Downloaded Model
Move the `best.pt` file you downloaded to:
```
C:\Users\ASUS\IcaptureSystemV2\backend\models\yolov5\best.pt
```

### 4.3 Test Your System
```powershell
cd C:\Users\ASUS\IcaptureSystemV2\backend
.\venv\Scripts\Activate.ps1
python app.py
```

---

## Troubleshooting

### "Model not found" error
- Make sure `best.pt` is in `backend\models\yolov5\`
- Check the filename is exactly `best.pt`

### Low accuracy
- Add more training images (at least 100 per class)
- Train for more epochs (try 200)
- Make sure annotations are accurate

### Colab disconnects
- Click the "Connect" button to reconnect
- Your training progress is saved

---

## Quick Reference

| Step | What to Do | Time |
|------|------------|------|
| 1 | Collect 150-600 images | 1-2 hours |
| 2 | Label images on Roboflow | 1-3 hours |
| 3 | Train on Google Colab | 30-60 min |
| 4 | Download & add to system | 5 min |

---

## Need Help?

- **Roboflow Docs**: https://docs.roboflow.com
- **YOLOv5 Docs**: https://docs.ultralytics.com
- **Google Colab**: https://colab.research.google.com
