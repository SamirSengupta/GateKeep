import traceback
try:
    from openai import OpenAI
    print("OpenAI imported OK")
    c = OpenAI(base_url="https://api.cerebras.ai/v1", api_key="test-key")
    print("Client created OK")
except Exception as e:
    traceback.print_exc()
