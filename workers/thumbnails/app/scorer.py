"""
Quality Scorer for Video Frames using OpenCV.
Computes Laplacian variance (sharpness), brightness, and contrast
to automatically identify the best thumbnail candidate.
"""

import cv2
import numpy as np
from typing import Tuple


class FrameQualityScorer:
    """Evaluates image clarity and visual aesthetic properties."""

    @staticmethod
    def compute_laplacian_variance(gray_frame: np.ndarray) -> float:
        """
        Calculates sharpness using Laplacian variance.
        Higher variance indicates more high-frequency edge content (sharper image).
        """
        laplacian = cv2.Laplacian(gray_frame, cv2.CV_64F)
        variance = float(laplacian.var())
        return round(variance, 2)

    @staticmethod
    def compute_brightness_and_contrast(gray_frame: np.ndarray) -> Tuple[float, float]:
        """
        Returns average brightness (0-255) and standard deviation (contrast).
        """
        mean_brightness = float(np.mean(gray_frame))
        contrast = float(np.std(gray_frame))
        return round(mean_brightness, 2), round(contrast, 2)

    @classmethod
    def evaluate_frame(cls, frame: np.ndarray) -> Tuple[float, dict]:
        """
        Computes composite score for a frame.
        Penalizes overly dark (< 40), blown out (> 220), or low-contrast frames.
        """
        if frame is None or frame.size == 0:
            return 0.0, {"error": "empty_frame"}

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        sharpness = cls.compute_laplacian_variance(gray)
        brightness, contrast = cls.compute_brightness_and_contrast(gray)

        # Baseline score is sharpness
        score = sharpness

        # Penalize underexposed (dark / black frames)
        if brightness < 40:
            score *= (brightness / 40.0) ** 2
        # Penalize overexposed (washed out / white frames)
        elif brightness > 220:
            score *= ((255 - brightness) / 35.0) ** 2

        # Penalize low contrast (flat / blank images)
        if contrast < 25:
            score *= (contrast / 25.0)

        metrics = {
            "sharpness": sharpness,
            "brightness": brightness,
            "contrast": contrast,
            "composite_score": round(score, 2),
        }

        return round(score, 2), metrics
