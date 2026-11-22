import os
from huggingface_hub.utils import constants
print('HF_HOME', constants.HF_HOME)
d=os.path.expanduser('~/.cache/huggingface')
print('exists', os.path.isdir(d))
if os.path.isdir(d):
    print(os.listdir(d)[:10])