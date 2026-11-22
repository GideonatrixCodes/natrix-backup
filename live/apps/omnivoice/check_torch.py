import torch
try:
    print('cuda version', torch.version.cuda)
except Exception as e:
    print('cuda attr err', e)
try:
    print('cuda available', torch.cuda.is_available())
except Exception as e:
    print('is_available err', e)
print('torch version', torch.__version__)