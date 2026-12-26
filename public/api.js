'use strict';
// The desktop server and the self-contained browser build use the same wire format.
// Keep the credential separate from the preferences and the planner's inputs.
const PromptAPI=(()=>{
  const defaults=Object.freeze({baseUrl:'https://api.openai.com/v1',format:'responses',model:'gpt-4.1-mini'});
  class ApiError extends Error {
    constructor(message,field){super(message);this.field=field}
  }
  function configure(options,key){
    const value=raw=>typeof raw==='string'?raw.trim():'';
    const base=value(options?.baseUrl),model=value(options?.model),format=options?.format;
    let url;
    try {url=new URL(base)} catch {}
    if(!url || base.length>1024 || !/^https?:\/\/[^/]/i.test(base) || /[\s\\?#@]/.test(base) ||
      url.username || url.password || /sk-[a-z0-9_-]{12,}/i.test(base) ||
      (url.protocol!=='https:' && !['localhost','127.0.0.1'].includes(url.hostname)))
      throw new ApiError('Enter an HTTPS base URL without credentials, query or fragment. HTTP works on localhost or 127.0.0.1.','base');
    const baseUrl=url.href.replace(/\/+$/,'').replace(/\/(?:chat\/completions|responses)$/i,'').replace(/\/+$/,'');
    if(!['responses','chat'].includes(format))throw new ApiError('Choose a supported API type.','format');
    if(!model || model.length>200 || /\s/.test(model) || /^sk-/i.test(model))
      throw new ApiError('Enter a model ID from your provider.','model');
    key=value(key);
    if(!/^[\x21-\x7e]{1,4096}$/.test(key))throw new ApiError('Enter just the API key, without spaces or a Bearer prefix.','key');
    if(key.length>=8 && (model.includes(key)||baseUrl.includes(key)))throw new ApiError('Use the API key field only for your key.','key');
    return {settings:{baseUrl,format,model},key};
  }
  const errors={
    400:'The API rejected the request. Check the model, API type and context size.',
    401:'The API rejected the key. Check the key and base URL in Settings.',
    403:'Access denied. Check the permissions for this key and model.',
    404:'API endpoint or model not found. Check the base URL, API type and model.',
    413:'The request is too large. Try less context.',
    429:'The API usage or rate limit was reached. Check your quota or try again later.'
  };
  function extract(data,format){
    const chat=format==='chat',choice=data?.choices?.[0];
    if(data?.error || data?.status==='failed' || data?.status==='cancelled')
      throw new ApiError('The API could not finish. Check your model and API type.');
    if(data?.status==='incomplete' || choice?.finish_reason==='length')
      throw new ApiError('The API returned a partial prompt. Try less context or a different model.');
    const list=v=>Array.isArray(v)?v:[];
    const parts=chat?list(choice?.message?.content):list(data?.output)
      .filter(item=>item?.type==='message' && (!item.role || item.role==='assistant')).flatMap(item=>list(item.content));
    if(choice?.message?.refusal || choice?.finish_reason==='content_filter' || parts.some(p=>p?.type==='refusal'))
      throw new ApiError('The model declined this request. Review your idea and attachments.');
    const direct=chat?choice?.message?.content:data?.output_text;
    const result=(typeof direct==='string'?direct:parts.filter(p=>p?.type===(chat?'text':'output_text') && typeof p.text==='string')
      .map(p=>p.text).join('\n')).trim();
    if(!result)throw new ApiError('The API returned no prompt text. Check the API type and model.');
    if(result.length>40000)throw new ApiError('The API returned over 40,000 characters. Try a shorter prompt.');
    return result;
  }
  async function generate({settings:{format,baseUrl,model},key},{instructions,input},signal){
    const chat=format==='chat';
    const body=chat?{model,messages:[{role:'system',content:instructions},{role:'user',content:input}]}:
      {model,instructions,input,store:false};
    try {
      const reply=await fetch(baseUrl+(chat?'/chat/completions':'/responses'),{
        method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body),signal
      });
      if(!reply.ok){
        await reply.body?.cancel();
        throw new ApiError(errors[reply.status] || 'API request failed (HTTP '+reply.status+'). Check the provider and try again.');
      }
      // Bound the decoded response even when a gateway omits Content-Length.
      let size=0,text='';
      const reader=reply.body?.getReader(),decoder=new TextDecoder();
      while(reader){
        const {value,done}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>2000000){await reader.cancel();throw new ApiError('The API response was too large. Try less context.')}
        text+=decoder.decode(value,{stream:true});
      }
      const result=extract(JSON.parse(text+decoder.decode()),format);
      if(key.length>=8 && result.includes(key))throw new ApiError('The API echoed the key. The result was discarded. Replace this key.');
      return result;
    } catch(error){
      signal?.throwIfAborted();
      if(error instanceof ApiError)throw error;
      if(error instanceof SyntaxError)throw new ApiError('Expected a JSON reply. Check the API base URL and API type.');
      // Provider bodies and transport errors may contain the credential.
      throw new ApiError('Cannot reach the API. Check the base URL and connection.'+
        (typeof window==='undefined'?'':' If your provider blocks browser requests, use Promptcraft for Windows.'));
    }
  }
  return {defaults,configure,generate,ApiError};
})();
if(typeof module!=='undefined')module.exports=PromptAPI;
