"""Compatibility entry point for the maintained ML trainer."""
from ml.train import train


if __name__ == "__main__":
    import json
    print(json.dumps(train(), indent=2))
