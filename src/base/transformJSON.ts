const transformData = (input: any) => {
    const result = {
      "property_type": {
        "debug_value": input.property_type.debug_value,
        "key_value": input.property_type.key_value
      },
      "type_operation": input.type_operation,
      "params": {}
    } as any;
  
    input.params.forEach((param: any) => {
      const key = Object.keys(param)[0];
      const value = param[key];
      
      result.params[key] = {
        "id_param": value.id_param,
        "key_value": value.key_value
      };
    });
  
    return result;
};

export function transformParams(params: { key: string; name: string }[]) {
  return params.reduce((acc, param) => {
    acc[param.key] = param;
    return acc;
  }, {} as any);
}

export default transformData