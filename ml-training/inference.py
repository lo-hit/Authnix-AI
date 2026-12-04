"""
Inference helper for trained AUTHENIX AI PyTorch checkpoint.
Explicitly refuses to fabricate predictions if checkpoint is missing.
"""

from pathlib import Path
import cv2
import numpy as np
import torch
from dataset_loader import DocumentTamperDataset
from train import TamperLocalizerNet


def run_inference(image_path: str, checkpoint_path: str = "checkpoints/authenix_unet.pt") -> dict:
    ckpt = Path(checkpoint_path)
    if not ckpt.exists():
        return {
            "prediction_available": False,
            "reason": f"Trained checkpoint not found at {checkpoint_path}. No synthetic score generated.",
        }

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = TamperLocalizerNet(in_channels=4).to(device)
    state = torch.load(ckpt, map_location=device)
    model.load_state_dict(state["model_state"])
    model.eval()

    bgr = cv2.imread(image_path, cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError(f"Could not decode image at {image_path}")

    resized = cv2.resize(bgr, (512, 512))
    ela = DocumentTamperDataset.compute_ela_channel(resized)
    rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    stacked = np.dstack([rgb, ela[..., None]])
    tensor = torch.from_numpy(stacked).permute(2, 0, 1).unsqueeze(0).float().to(device)

    with torch.no_grad():
        cls_logit, mask_logit = model(tensor)
        prob = float(torch.sigmoid(cls_logit).item())
        mask_prob = torch.sigmoid(mask_logit).squeeze().cpu().numpy()

    return {
        "prediction_available": True,
        "tamper_probability": round(prob, 4),
        "predicted_label": "Manipulated Indicator" if prob >= 0.5 else "Low Anomaly Indicator",
        "suspicious_pixel_ratio": float((mask_prob > 0.5).mean()),
    }
