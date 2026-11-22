import os, huggingface_hub
print('HF_HOME', huggingface_hub.constants.HF_HOME)
d=os.path.expanduser('~/.cache/huggingface')
print('exists', os.path.isdir(d))
if os.path.isdir(d):
    print(os.listdir(d)[:10])